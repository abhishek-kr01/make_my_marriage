import { randomUUID } from "node:crypto";
import { join } from "node:path";
import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { Types, mongo } from "mongoose";
import sharp from "sharp";
import type {
  AlbumDTO,
  DownloadGrant,
  MediaDTO,
  PublicGallery,
  UploadResult,
  UsageDTO,
} from "@/shared/contracts/media";

test.skip(
  process.env.MEDIA_E2E !== "1",
  "Requires the local private storage and isolated MongoDB fixtures",
);

const api = "/api/v1";
const storageOrigin = "http://127.0.0.1:3196";

async function checkResponsive(page: Page, screen: string) {
  for (const width of [320, 390, 768, 1024, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
    if (process.env.MEDIA_VISUAL_DIR) {
      await page.screenshot({
        path: join(process.env.MEDIA_VISUAL_DIR, `${screen}-${width}.png`),
        fullPage: true,
        animations: "disabled",
      });
    }
  }
}
const mutation = (origin: string, data?: unknown) => ({
  headers: { Origin: origin },
  ...(data !== undefined && { data }),
});
const json = async <T>(
  response: Awaited<ReturnType<APIRequestContext["get"]>>,
  status = 200,
) => {
  expect(response.status(), await response.text()).toBe(status);
  return ((await response.json()) as { data: T }).data;
};

async function newWedding(request: APIRequestContext, origin: string) {
  expect(
    (
      await request.post(
        api + "/auth/signup",
        mutation(origin, {
          name: "Gallery Organizer",
          email: `media-${randomUUID()}@example.invalid`,
          password: "local test passphrase",
        }),
      )
    ).status(),
  ).toBe(201);
  return json<{ id: string }>(
    await request.post(
      api + "/weddings",
      mutation(origin, {
        title: "Aarav and Meera’s wedding",
        couple: { partnerOneName: "Aarav", partnerTwoName: "Meera" },
      }),
    ),
    201,
  );
}

async function pregenerate(
  context: APIRequestContext,
  origin: string,
  path: string,
  sizeBytes: number,
  purpose?: string,
  albumId?: string,
) {
  const result = await json<UploadResult>(
    await context.post(
      path,
      mutation(origin, {
        items: [
          {
            filename: "Wedding photo.png",
            contentType: "image/png",
            sizeBytes,
            purpose,
            albumId,
          },
        ],
      }),
    ),
    201,
  );
  const grant = result.items[0].grant;
  expect(grant).toBeTruthy();
  return grant!;
}

async function available(context: APIRequestContext, path: string) {
  await expect
    .poll(async () => {
      const response = await context.get(path);
      return response.ok()
        ? (await response.json()).data.status
        : response.status();
    })
    .toBe("AVAILABLE");
  return json<MediaDTO>(await context.get(path));
}

test("privately shares validated gallery media and revokes guest access", async ({
  page,
  playwright,
  request,
  baseURL,
}) => {
  test.setTimeout(90_000);
  const origin = baseURL!;
  const owner = page.request;
  const wedding = await newWedding(owner, origin);
  const stranger = await playwright.request.newContext({ baseURL: origin });
  const db = new mongo.MongoClient(process.env.MONGODB_URI!);
  await db.connect();
  try {
    await newWedding(stranger, origin);
    const album = await json<AlbumDTO>(
      await owner.post(
        api + "/albums",
        mutation(origin, {
          name: "Wedding ceremony",
          guestVisible: true,
          guestUploadsEnabled: true,
        }),
      ),
      201,
    );
    expect((await stranger.get(`${api}/albums/${album.id}`)).status()).toBe(
      404,
    );
    const secret = await json<AlbumDTO>(
      await owner.post(
        api + "/albums",
        mutation(origin, { name: "Private family album" }),
      ),
      201,
    );
    await json(
      await owner.patch(
        api + "/gallery/settings",
        mutation(origin, { galleryEnabled: true, guestUploadsEnabled: true }),
      ),
    );
    const { url } = await json<{ url: string }>(
      await owner.post(api + "/gallery/link", mutation(origin)),
      201,
    );
    const location = new URL(url);
    const token = location.pathname.split("/").at(-1)!;
    const access = `${api}/public/galleries/${token}`;
    const gallery = await json<PublicGallery>(await request.get(access));
    expect(gallery.albums.map((a) => a.id)).toEqual([album.id]);
    expect(
      (await request.get(`${access}/albums/${secret.id}/photos`)).status(),
    ).toBe(404);

    const png = await sharp({
      create: { width: 96, height: 72, channels: 3, background: "#722f43" },
    })
      .png()
      .withMetadata()
      .toBuffer();
    const grant = await pregenerate(
      request,
      origin,
      `${access}/albums/${album.id}/uploads`,
      png.length,
    );
    const upload = `${access}/uploads/${grant.assetId}`;
    expect(
      (
        await request.post(
          upload + "/finalize",
          mutation(origin, { generation: 1 }),
        )
      ).status(),
    ).toBe(409);
    expect(
      (
        await request.put(grant.uploadUrl, {
          data: png,
          headers: { "Content-Type": "image/webp" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.put(grant.uploadUrl, {
          data: png,
          headers: grant.requiredHeaders,
        })
      ).ok(),
    ).toBeTruthy();
    const finalize = () =>
      request.post(upload + "/finalize", mutation(origin, { generation: 1 }));
    expect(
      (await Promise.all([finalize(), finalize()])).every((response) =>
        [200, 202].includes(response.status()),
      ),
    ).toBeTruthy();
    const publicStatus = await available(request, upload);
    expect(Object.keys(publicStatus).sort()).toEqual(["id", "status"]);
    const detail = await available(owner, `${api}/media/${grant.assetId}`);
    expect(detail.source).toBe("GUEST");
    expect((await stranger.get(`${api}/media/${grant.assetId}`)).status()).toBe(
      404,
    );
    expect(
      (
        await owner.patch(
          `${api}/albums/${secret.id}`,
          mutation(origin, {
            coverAssetId: grant.assetId,
            expectedRevision: secret.revision,
          }),
        )
      ).status(),
    ).toBe(404);

    const download = await json<DownloadGrant>(
      await request.post(
        `${access}/photos/${grant.assetId}/download`,
        mutation(origin),
      ),
    );
    const image = await request.get(download.url);
    expect(image.ok()).toBeTruthy();
    const metadata = await sharp(await image.body()).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.exif).toBeUndefined();
    expect(image.headers()["content-disposition"]).toContain("attachment");
    expect(
      (
        await request.post(
          `${access}/photos/${grant.assetId}/report`,
          mutation(origin, {
            category: "PRIVACY",
            description: "Please review this shared image.",
          }),
        )
      ).status(),
    ).toBe(202);
    expect(
      await db
        .db()
        .collection("abuse_reports")
        .countDocuments({ assetId: new Types.ObjectId(grant.assetId) }),
    ).toBe(1);

    const guest = await page.context().browser()!.newPage();
    try {
      await guest.setViewportSize({ width: 320, height: 844 });
      let simulatedExpiry = false;
      await guest.route(
        /127\.0\.0\.1:3196\/.*\/thumbnail\.webp\?/,
        async (route) => {
          if (!simulatedExpiry && route.request().method() === "GET") {
            simulatedExpiry = true;
            await route.fulfill({ status: 403 });
          } else {
            await route.continue();
          }
        },
      );
      await guest.goto(url);
      const refreshed = guest.waitForResponse((response) =>
        response.url().endsWith(`/photos/${grant.assetId}/thumbnail`),
      );
      await guest.getByRole("button", { name: "View album" }).click();
      await expect(
        guest.getByRole("heading", { name: album.name }),
      ).toBeVisible();
      await expect(
        guest.getByRole("img", { name: "Open wedding photo 1" }),
      ).toBeVisible();
      const renewed = await refreshed;
      expect(renewed.status()).toBe(307);
      expect(renewed.headers()["cache-control"]).toContain("no-store");
      await expect
        .poll(() =>
          guest
            .getByRole("img", { name: "Open wedding photo 1" })
            .evaluate((image: HTMLImageElement) => image.naturalWidth),
        )
        .toBeGreaterThan(0);
      expect(
        await guest.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(320);
      await guest.getByLabel("Select photos").setInputFiles({
        name: "Browser photo.png",
        mimeType: "image/png",
        buffer: png,
      });
      await guest
        .getByRole("button", { name: "Upload selected photos" })
        .click();
      await expect(
        guest.getByRole("img", { name: "Open wedding photo 2" }),
      ).toBeVisible();
      await checkResponsive(guest, "guest-gallery");
    } finally {
      await guest.close();
    }

    await page.goto("/gallery");
    await expect(page.getByText(album.name, { exact: true })).toBeVisible();
    await checkResponsive(page, "organizer-gallery");

    const rotated = await json<{ url: string }>(
      await owner.post(api + "/gallery/link/rotate", mutation(origin)),
    );
    expect(rotated.url).not.toBe(url);
    expect((await request.get(access)).status()).toBe(404);
    expect(
      (
        await request.get(`${access}/photos/${grant.assetId}/thumbnail`, {
          maxRedirects: 0,
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await request.post(
          `${access}/photos/${grant.assetId}/download`,
          mutation(origin),
        )
      ).status(),
    ).toBe(404);
    expect((await request.get(download.url)).ok()).toBeTruthy();
    const rotatedPath =
      api +
      "/public/galleries/" +
      new URL(rotated.url).pathname.split("/").at(-1);
    expect(
      (
        await owner.delete(
          `${api}/albums/${album.id}?expectedRevision=${album.revision}`,
          mutation(origin),
        )
      ).status(),
    ).toBe(202);
    expect(
      (await request.get(`${rotatedPath}/albums/${album.id}/photos`)).status(),
    ).toBe(404);
    expect(
      (
        await request.post(
          `${rotatedPath}/photos/${grant.assetId}/download`,
          mutation(origin),
        )
      ).status(),
    ).toBe(404);

    await db
      .db()
      .collection("media_assets")
      .updateMany(
        { weddingId: new Types.ObjectId(wedding.id) },
        {
          $set: {
            "upload.expiresAt": new Date(0),
            writesSettleAt: new Date(0),
          },
        },
      );
    await expect
      .poll(
        async () => {
          await owner.get("/api/internal/jobs/process", {
            headers: { Authorization: "Bearer " + process.env.CRON_SECRET },
          });
          return (
            await json<UsageDTO>(
              await owner.get(api + "/weddings/current/usage"),
            )
          ).usage.storedPhotoCount;
        },
        { timeout: 15_000 },
      )
      .toBe(0);
    await owner.post(api + "/gallery/link/revoke", mutation(origin));
    expect((await request.get(rotatedPath)).status()).toBe(404);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/gallery");
    await expect(
      page.getByRole("heading", { name: "Photo gallery" }),
    ).toBeVisible();
    await expect(
      page.getByText("Private family album", { exact: true }),
    ).toBeVisible();
  } finally {
    await db.close();
    await stranger.dispose();
  }
});

test("validates image content, enforces quotas, and keeps receipts private", async ({
  page,
  request,
  baseURL,
}) => {
  const origin = baseURL!;
  const owner = page.request;
  const db = new mongo.MongoClient(process.env.MONGODB_URI!);
  await db.connect();
  try {
    const wedding = await newWedding(owner, origin);
    const row = { _id: new Types.ObjectId(wedding.id) };
    const png = await sharp({
      create: { width: 32, height: 32, channels: 3, background: "#fff" },
    })
      .png()
      .toBuffer();
    const albums = await json<AlbumDTO>(
      await owner.post(api + "/albums", mutation(origin, { name: "Album" })),
      201,
    );
    await db
      .db()
      .collection("weddings")
      .updateOne(row, { $set: { "limits.storageBytes": 100 } });
    const rejected = await json<UploadResult>(
      await owner.post(
        api + "/media/uploads",
        mutation(origin, {
          items: [
            {
              purpose: "GALLERY_PHOTO",
              albumId: albums.id,
              filename: "photo.png",
              contentType: "image/png",
              sizeBytes: png.length,
            },
          ],
        }),
      ),
    );
    expect(rejected.items[0].error?.code).toBe("MEDIA_LIMIT");
    await db
      .db()
      .collection("weddings")
      .updateOne(row, { $set: { "limits.storageBytes": 2_000_000 } });

    const bad = Buffer.from("fake PNG bytes");
    const invalid = await pregenerate(
      owner,
      origin,
      api + "/media/uploads",
      bad.length,
      "RECEIPT",
    );
    expect(
      (
        await request.put(invalid.uploadUrl, {
          data: bad,
          headers: invalid.requiredHeaders,
        })
      ).ok(),
    ).toBeTruthy();
    await json(
      await owner.post(
        `${api}/media/${invalid.assetId}/finalize`,
        mutation(origin, { generation: 1 }),
      ),
      202,
    );
    await expect
      .poll(
        async () =>
          (
            await json<MediaDTO>(
              await owner.get(`${api}/media/${invalid.assetId}`),
            )
          ).failureCode,
      )
      .toBe("INVALID_IMAGE");

    const receipt = await pregenerate(
      owner,
      origin,
      api + "/media/uploads",
      png.length,
      "RECEIPT",
    );
    expect(
      (
        await request.put(receipt.uploadUrl, {
          data: png,
          headers: receipt.requiredHeaders,
        })
      ).ok(),
    ).toBeTruthy();
    await json(
      await owner.post(
        `${api}/media/${receipt.assetId}/finalize`,
        mutation(origin, { generation: 1 }),
      ),
      202,
    );
    const asset = await available(owner, `${api}/media/${receipt.assetId}`);
    const expense = await json<{ id: string; receiptAssetId: string }>(
      await owner.post(
        api + "/expenses",
        mutation(origin, {
          title: "Venue deposit",
          amountInPaise: 10000,
          category: "Venue",
          expenseDate: "2027-01-01",
          receiptAssetId: asset.id,
        }),
      ),
      201,
    );
    expect(expense.receiptAssetId).toBe(asset.id);
    expect(
      (
        await request.post(
          `${api}/media/${asset.id}/download`,
          mutation(origin, {}),
        )
      ).status(),
    ).toBe(401);
    expect(
      (
        await owner.delete(
          `${api}/media/${asset.id}?expectedRevision=${asset.revision}`,
          mutation(origin),
        )
      ).status(),
    ).toBe(409);
    const download = await json<DownloadGrant>(
      await owner.post(
        `${api}/media/${asset.id}/download`,
        mutation(origin, {}),
      ),
    );
    expect((await request.get(download.url)).ok()).toBeTruthy();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/expenses");
    await page.getByRole("button", { name: "Record expense" }).first().click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Expense title").fill("Reception deposit");
    await form.getByLabel("Amount in rupees").fill("1250");
    await form.getByLabel("Receipt image").setInputFiles({
      name: "Reception receipt.png",
      mimeType: "image/png",
      buffer: png,
    });
    await form.getByRole("button", { name: "Upload receipt" }).click();
    await expect(
      form.getByText("Receipt ready to attach when you save."),
    ).toBeVisible();
    await checkResponsive(page, "expense-receipt");
    await form.getByRole("button", { name: "Record expense" }).click();
    await expect(form).toHaveCount(0);
    await expect(
      page.getByText("Reception deposit", { exact: true }),
    ).toBeVisible();

    await json(await owner.post(api + "/websites", mutation(origin, {})), 201);
    await page.goto("/website");
    await page.getByLabel("Cover photograph").setInputFiles({
      name: "Wedding cover.png",
      mimeType: "image/png",
      buffer: png,
    });
    await page.getByRole("button", { name: "Save cover" }).click();
    await expect(page.getByText("Cover image saved.")).toBeVisible();
    const website = await json<{ customization: { heroAssetId: string } }>(
      await owner.get(api + "/websites/current"),
    );
    const cover = await available(
      owner,
      `${api}/media/${website.customization.heroAssetId}`,
    );
    expect(cover.purpose).toBe("WEBSITE_HERO");
    const siteCover = await owner.get(api + "/websites/current/cover");
    expect(siteCover.ok()).toBeTruthy();
    expect((await sharp(await siteCover.body()).metadata()).format).toBe(
      "webp",
    );
  } finally {
    await db.close();
  }
});

test("issues upload grants as transfers start and retries only incomplete files", async ({
  page,
  baseURL,
}) => {
  const origin = baseURL!;
  const owner = page.request;
  await newWedding(owner, origin);
  await json<AlbumDTO>(
    await owner.post(
      api + "/albums",
      mutation(origin, { name: "Upload queue" }),
    ),
    201,
  );
  const png = await sharp({
    create: { width: 32, height: 32, channels: 3, background: "#722f43" },
  })
    .png()
    .toBuffer();
  const grants: string[][] = [];
  const assetIds = new Map<string, string>();
  let processingHeld = true;
  let firstStatusPolled = false;
  let interrupted = false;

  await page.route("**/api/v1/media/uploads", async (route) => {
    const items = (
      route.request().postDataJSON() as { items: { filename: string }[] }
    ).items;
    grants.push(items.map((item) => item.filename));
    const response = await route.fetch();
    const result = (await response.json()) as { data: UploadResult };
    for (const item of result.data.items) {
      if (item.grant)
        assetIds.set(items[item.index].filename, item.grant.assetId);
    }
    await route.fulfill({ response });
  });
  await page.route(`${storageOrigin}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (
      route.request().method() === "PUT" &&
      !interrupted &&
      pathname.endsWith("/" + assetIds.get("retry.png"))
    ) {
      interrupted = true;
      await route.abort("failed");
      return;
    }
    await route.continue();
  });
  await page.route(/\/api\/v1\/media\/[0-9a-f]{24}$/, async (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-1);
    if (
      id === assetIds.get("first.png") &&
      route.request().method() === "GET"
    ) {
      firstStatusPolled = true;
      if (processingHeld) {
        await route.fulfill({ json: { data: { id, status: "PROCESSING" } } });
        return;
      }
    }
    await route.continue();
  });

  await page.goto("/gallery");
  await page.getByRole("button", { name: "Open album" }).click();
  await page.getByLabel("Select photos").setInputFiles(
    ["first.png", "retry.png", "last.png"].map((name) => ({
      name,
      mimeType: "image/png",
      buffer: png,
    })),
  );
  await page.getByRole("button", { name: "Upload selected photos" }).click();
  await expect.poll(() => grants.length).toBe(3);
  expect(grants).toEqual([["first.png"], ["retry.png"], ["last.png"]]);
  await expect.poll(() => firstStatusPolled).toBe(true);
  processingHeld = false;
  await expect(
    page.getByRole("button", { name: "Retry incomplete photos" }),
  ).toBeEnabled();
  const retryId = assetIds.get("retry.png");
  await page.getByRole("button", { name: "Retry incomplete photos" }).click();
  await expect(page.getByRole("button", { name: "Delete photo" })).toHaveCount(
    3,
  );
  expect(grants).toHaveLength(3);
  await available(owner, `${api}/media/${retryId}`);
  await expect(
    page.getByRole("button", { name: "Upload selected photos" }),
  ).toBeDisabled();
});

test("organizer upload completion cannot replace a different album's photos", async ({
  page,
  baseURL,
}) => {
  const origin = baseURL!;
  const owner = page.request;
  await newWedding(owner, origin);
  const first = await json<AlbumDTO>(
    await owner.post(
      api + "/albums",
      mutation(origin, { name: "First album" }),
    ),
    201,
  );
  await json<AlbumDTO>(
    await owner.post(
      api + "/albums",
      mutation(origin, { name: "Second album" }),
    ),
    201,
  );
  let refreshReceived = false;
  let releaseRefresh!: () => void;
  const holdRefresh = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  let photoRequests = 0;
  await page.route(`**/api/v1/albums/${first.id}/photos?*`, async (route) => {
    if (++photoRequests === 2) {
      refreshReceived = true;
      await holdRefresh;
    }
    await route.continue();
  });
  const openAlbum = (name: string) =>
    page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name }) })
      .getByRole("button", { name: "Open album" })
      .click();
  const png = await sharp({
    create: { width: 32, height: 32, channels: 3, background: "#722f43" },
  })
    .png()
    .toBuffer();
  try {
    await page.goto("/gallery");
    await openAlbum("First album");
    await page.getByLabel("Select photos").setInputFiles({
      name: "first-album.png",
      mimeType: "image/png",
      buffer: png,
    });
    await page.getByRole("button", { name: "Upload selected photos" }).click();
    await expect.poll(() => refreshReceived).toBe(true);
    await page.getByRole("button", { name: "All albums" }).click();
    await openAlbum("Second album");
    const refreshed = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === `${api}/albums/${first.id}/photos`,
    );
    releaseRefresh();
    await refreshed;
    await expect(
      page.getByRole("heading", { name: "Second album" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Delete photo" }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "All albums" }).click();
    await openAlbum("First album");
    await expect(
      page.getByRole("button", { name: "Delete photo" }),
    ).toHaveCount(1);
  } finally {
    releaseRefresh();
  }
});

test("keeps late storage writes tracked for deleted and recovered uploads", async ({
  request,
  baseURL,
}) => {
  const origin = baseURL!;
  await newWedding(request, origin);
  const db = new mongo.MongoClient(process.env.MONGODB_URI!);
  const storage = new S3Client({
    region: "auto",
    endpoint: storageOrigin,
    forcePathStyle: true,
    credentials: {
      accessKeyId: "website-fixture-account",
      secretAccessKey: "local-playwright-cover-key",
    },
  });
  try {
    const png = await sharp({
      create: { width: 32, height: 32, channels: 3, background: "#722f43" },
    })
      .png()
      .toBuffer();
    const [deleted, recovered, control] = await Promise.all(
      Array.from({ length: 3 }, () =>
        pregenerate(
          request,
          origin,
          api + "/media/uploads",
          png.length,
          "RECEIPT",
        ),
      ),
    );
    const recoveredUrl = `${api}/media/${recovered.assetId}`;
    expect(
      (
        await request.put(recovered.uploadUrl, {
          data: png,
          headers: recovered.requiredHeaders,
        })
      ).ok(),
    ).toBeTruthy();
    await json(
      await request.post(
        recoveredUrl + "/finalize",
        mutation(origin, { generation: 1 }),
      ),
      202,
    );
    await available(request, recoveredUrl);

    const assets = db.db().collection("media_assets");
    const ids = [deleted, recovered, control].map(
      (grant) => new Types.ObjectId(grant.assetId),
    );
    const [deletedId, recoveredId, controlId] = ids;
    const [deletedKey, recoveredKey] = [deleted, recovered].map(
      (grant) =>
        new URL(grant.uploadUrl).pathname.replace(
          /^\/website-covers\/staging\//,
          "",
        ) + "/abandoned-attempt.webp",
    );
    const past = new Date(0);
    const settling = new Date(Date.now() + 120_000);
    await Promise.all([
      assets.updateOne(
        { _id: deletedId },
        {
          $set: {
            status: "DELETING",
            cleanupAfter: past,
            writesSettleAt: settling,
            cleanupKeys: [deletedKey],
          },
        },
      ),
      assets.updateOne(
        { _id: recoveredId },
        {
          $set: {
            stagingCleanupAt: past,
            writesSettleAt: settling,
            cleanupKeys: [recoveredKey],
          },
        },
      ),
      assets.updateOne({ _id: controlId }, { $set: { cleanupAfter: past } }),
    ]);
    const runCleanup = () =>
      request.get("/api/internal/jobs/process", {
        headers: { Authorization: "Bearer " + process.env.CRON_SECRET },
      });
    await expect
      .poll(async () => {
        await runCleanup();
        return assets.countDocuments({ _id: controlId });
      })
      .toBe(0);
    expect(
      await assets.countDocuments({ _id: deletedId, cleanupKeys: deletedKey }),
    ).toBe(1);
    expect(
      await assets.countDocuments({
        _id: recoveredId,
        cleanupKeys: recoveredKey,
      }),
    ).toBe(1);

    const bucket = "website-covers";
    await Promise.all(
      [deletedKey, recoveredKey].map((Key) =>
        storage.send(new PutObjectCommand({ Bucket: bucket, Key, Body: png })),
      ),
    );
    await assets.updateMany(
      { _id: { $in: [deletedId, recoveredId] } },
      { $set: { writesSettleAt: past } },
    );
    await expect
      .poll(async () => {
        await runCleanup();
        return assets.countDocuments({
          _id: { $in: [deletedId, recoveredId] },
          cleanupKeys: { $exists: true },
        });
      })
      .toBe(0);
    expect(await assets.countDocuments({ _id: deletedId })).toBe(0);
    expect(
      await assets.countDocuments({ _id: recoveredId, status: "AVAILABLE" }),
    ).toBe(1);
    for (const Key of [deletedKey, recoveredKey])
      await expect(
        storage.send(new HeadObjectCommand({ Bucket: bucket, Key })),
      ).rejects.toMatchObject({
        $metadata: { httpStatusCode: 404 },
      });
  } finally {
    storage.destroy();
    await db.close();
  }
});

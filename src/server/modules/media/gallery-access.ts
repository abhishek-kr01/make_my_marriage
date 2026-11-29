import "server-only";
import { randomBytes } from "node:crypto";
import { Types, type ClientSession } from "mongoose";
import { authConfig } from "@/config/auth-config";
import { authUnavailable } from "@/server/auth/auth-errors";
import { tokenDigest, type SessionIdentity } from "@/server/auth/auth-tokens";
import {
  decryptRecoveryToken,
  encryptRecoveryToken,
} from "@/server/auth/recovery-secret";
import { consume } from "@/server/modules/auth/auth-rate-limit";
import { organizerMutation } from "@/server/modules/organizers/organizer-members";
import { requireWeddingAccess } from "@/server/modules/weddings/wedding-access";
import {
  weddingStore,
  withinWeddingRetention,
  type WeddingRecord,
} from "@/server/modules/weddings/wedding-store";
import type { GallerySettings } from "@/shared/contracts/media";
import {
  mediaConflict,
  mediaMissing,
  mediaStore,
  type GalleryLinkRow,
} from "./media-store";

function galleryKey() {
  const key = Buffer.from(process.env.GALLERY_LINK_KEY ?? "", "base64url");
  if (key.length !== 32) throw authUnavailable();
  return key;
}

function activeLink(link: GalleryLinkRow | null, wedding: WeddingRecord) {
  return (
    !!link &&
    link.status === "ACTIVE" &&
    link.credentialVersion === wedding.credentialVersion &&
    (!link.expiresAt || link.expiresAt > new Date())
  );
}

function settings(
  wedding: WeddingRecord,
  link: GalleryLinkRow | null,
): GallerySettings {
  return {
    galleryEnabled: wedding.settings?.galleryEnabled ?? false,
    guestUploadsEnabled: wedding.settings?.guestUploadsEnabled ?? false,
    linkStatus: !link
      ? "NONE"
      : activeLink(link, wedding)
        ? "ACTIVE"
        : "REVOKED",
  };
}

export async function gallerySettings(userId: string) {
  const { wedding } = await requireWeddingAccess(userId);
  const { links } = await mediaStore();
  return settings(wedding, await links.findOne({ weddingId: wedding._id }));
}

export async function saveGallerySettings(
  identity: SessionIdentity,
  input: {
    galleryEnabled?: boolean;
    guestUploadsEnabled?: boolean;
  },
) {
  const { weddings } = await weddingStore();
  const { links } = await mediaStore();
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const patch = Object.fromEntries(
      Object.entries(input).map(([name, value]) => [`settings.${name}`, value]),
    );
    await weddings.updateOne(
      { _id: wedding._id },
      { $set: patch, $inc: { accessVersion: 1 } },
      { session },
    );
    const current = await weddings
      .findById(wedding._id)
      .session(session)
      .lean();
    if (!current) throw mediaMissing();
    return settings(
      current,
      await links.findOne({ weddingId: wedding._id }, { session }),
    );
  });
}

export async function changeGalleryLink(
  identity: SessionIdentity,
  action: "create" | "rotate" | "revoke",
) {
  const { links } = await mediaStore();
  const { weddings } = await weddingStore();
  return organizerMutation(identity, false, async ({ wedding }, session) => {
    const current = await links.findOne(
      { weddingId: wedding._id },
      { session },
    );
    if (action === "revoke") {
      if (current?.status === "ACTIVE") {
        await links.updateOne(
          { _id: current._id },
          { $set: { status: "REVOKED", revokedAt: new Date() } },
          { session },
        );
        await weddings.updateOne(
          { _id: wedding._id },
          { $inc: { accessVersion: 1 } },
          { session },
        );
      }
      return null;
    }
    if (!wedding.settings?.galleryEnabled)
      throw mediaConflict(
        "GALLERY_DISABLED",
        "Enable guest gallery access before sharing a link.",
      );
    const id = current?._id ?? new Types.ObjectId();
    const key = galleryKey();
    const root = `${authConfig().origin}/gallery/`;
    if (current && action === "create") {
      if (!activeLink(current, wedding))
        throw mediaConflict(
          "GALLERY_LINK_REVOKED",
          "Rotate the gallery link to share it again.",
        );
      const token = decryptRecoveryToken(
        current.encryptedToken,
        key,
        `gallery:${id}`,
      );
      return {
        created: false,
        data: {
          url: root + token,
          generation: current.generation,
          expiresAt: current.expiresAt?.toISOString(),
        },
      };
    }
    const token = randomBytes(32).toString("base64url");
    const generation = (current?.generation ?? 0) + 1;
    await links.replaceOne(
      { _id: id },
      {
        weddingId: wedding._id,
        credentialVersion: wedding.credentialVersion,
        tokenDigest: tokenDigest(token),
        encryptedToken: encryptRecoveryToken(token, key, `gallery:${id}`),
        keyVersion: "1",
        generation,
        status: "ACTIVE",
        issuedAt: new Date(),
      },
      { upsert: true, session },
    );
    await weddings.updateOne(
      { _id: wedding._id },
      { $inc: { accessVersion: 1 } },
      { session },
    );
    return { created: !current, data: { url: root + token, generation } };
  });
}

export async function galleryCredential(
  token: string,
  session?: ClientSession,
) {
  if (!/^[a-z\d_-]{43}$/i.test(token)) throw mediaMissing();
  const { links } = await mediaStore();
  const link = await links.findOne(
    { tokenDigest: tokenDigest(token), status: "ACTIVE" },
    { session },
  );
  if (!link) throw mediaMissing();
  const wedding = await galleryWedding(
    link.weddingId,
    link.generation,
    session,
  );
  return { wedding, link };
}

export async function galleryWedding(
  weddingId: Types.ObjectId,
  generation: number,
  session?: ClientSession,
) {
  const [{ weddings }, { links }] = await Promise.all([
    weddingStore(),
    mediaStore(),
  ]);
  const wedding = await weddings
    .findOne({ _id: weddingId, lifecycle: "ACTIVE" })
    .session(session ?? null)
    .lean();
  if (!wedding?.settings?.galleryEnabled || !withinWeddingRetention(wedding))
    throw mediaMissing();
  const current = await links.findOne(
    { weddingId, generation, status: "ACTIVE" },
    { session },
  );
  if (!activeLink(current, wedding)) throw mediaMissing();
  return wedding;
}

export async function limitGallery(
  token: string,
  action: "read" | "upload" | "status" | "finalize" | "report",
) {
  const limits = {
    read: [1800, 120],
    upload: [240, 45],
    status: [3600, 400],
    finalize: [240, 90],
    report: [240, 8],
  } as const;
  const [globalLimit, linkLimit] = limits[action];
  await consume(`gallery-${action}`, "global", globalLimit);
  await consume(`gallery-${action}`, tokenDigest(token), linkLimit);
}

"use client";

import { restoreSession } from "@/features/auth/session-controls";
import {
  organizerRequest,
  OrganizerRequestError,
} from "@/features/organizers/organizer-client";
import type {
  DownloadGrant,
  MediaDTO,
  UploadGrant,
  UploadItem,
  UploadResult,
} from "@/shared/contracts/media";

export type MediaTarget = {
  purpose: UploadItem["purpose"];
  albumId?: string;
  guestToken?: string;
};
type Status = Pick<MediaDTO, "id" | "status" | "failureCode">;
export type FileProgress = {
  name: string;
  percent: number;
  status: string;
  error?: string;
};
const base = "/api/v1";

export async function mediaRequest<T>(
  path: string,
  method = "GET",
  body?: unknown,
  guest = false,
): Promise<T> {
  try {
    return await organizerRequest<T>(path, method, body);
  } catch (error) {
    if (
      !guest &&
      error instanceof OrganizerRequestError &&
      error.code === "ACCESS_EXPIRED" &&
      (await restoreSession())
    )
      return organizerRequest<T>(path, method, body);
    throw error;
  }
}

function transfer(
  file: File,
  grant: UploadGrant,
  progress: (percent: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(grant.method, grant.uploadUrl);
    request.timeout = 180_000;
    for (const [name, value] of Object.entries(grant.requiredHeaders))
      request.setRequestHeader(name, value);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable)
        progress(Math.round((event.loaded / event.total) * 100));
    };
    const failed = () =>
      reject(
        new Error("The file could not be uploaded. Select it and try again."),
      );
    request.onerror = failed;
    request.ontimeout = failed;
    request.onload = () =>
      request.status >= 200 && request.status < 300 ? resolve() : failed();
    request.send(file);
  });
}

function failureText(code?: string) {
  switch (code) {
    case "INVALID_IMAGE":
      return "This file could not be verified as a still image.";
    case "INVALID_IMAGE_SIZE":
      return "The uploaded size did not match the selected file.";
    case "UPLOAD_ACCESS_ENDED":
      return "Access changed before this upload could be published.";
    case "MEDIA_LIMIT":
      return "This wedding has reached its storage limit.";
    default:
      return "Image processing failed. Select the file and try again.";
  }
}

export type MediaUploadFile = { file: File; grant?: UploadGrant };
type UploadOutcome = { id: string } | { retry: MediaUploadFile };

export async function uploadImages(
  files: readonly MediaUploadFile[],
  target: MediaTarget,
  update: (index: number, version: Partial<FileProgress>) => void = () => {},
): Promise<UploadOutcome[]> {
  const guest = Boolean(target.guestToken);
  const mediaBase = guest
    ? `${base}/public/galleries/${target.guestToken}/uploads`
    : target.purpose === "PROFILE"
      ? `${base}/users/me/media`
      : `${base}/media`;
  const path = guest
    ? `${base}/public/galleries/${target.guestToken}/albums/${target.albumId}/uploads`
    : `${mediaBase}/uploads`;
  const outcomes: UploadOutcome[] = [];
  const processing: Promise<void>[] = [];

  async function finalize(grant: UploadGrant) {
    const { data } = await mediaRequest<{ data: Status }>(
      `${mediaBase}/${grant.assetId}/finalize`,
      "POST",
      { generation: grant.generation },
      guest,
    );
    return data;
  }

  async function waitForImage(
    index: number,
    entry: MediaUploadFile,
    data: Status,
  ) {
    for (
      let attempts = 0;
      attempts < 18 && data.status === "PROCESSING";
      attempts++
    ) {
      await new Promise((resolve) =>
        window.setTimeout(resolve, Math.min(1000 * (attempts + 1), 4000)),
      );
      ({ data } = await mediaRequest<{ data: Status }>(
        `${mediaBase}/${data.id}`,
        "GET",
        undefined,
        guest,
      ));
    }
    if (data.status === "AVAILABLE") {
      update(index, { status: "Ready" });
      return { id: data.id };
    }
    if (data.status === "PROCESSING") {
      update(index, {
        status: "Still processing. Check the upload again shortly.",
      });
      return { retry: entry };
    }
    update(index, { status: "Failed", error: failureText(data.failureCode) });
    return { retry: { file: entry.file } };
  }

  let nextIndex = 0;
  async function transferFiles() {
    while (nextIndex < files.length) {
      const index = nextIndex++;
      const { file } = files[index];
      let { grant } = files[index];
      const failed = (failure: unknown) => {
        outcomes[index] = { retry: { file, grant } };
        update(index, {
          status: "Failed",
          error: failure instanceof Error ? failure.message : "Try again.",
        });
      };
      try {
        let data: Status | undefined;
        if (grant) {
          try {
            data = await finalize(grant);
          } catch (failure) {
            if (!(failure instanceof OrganizerRequestError)) throw failure;
            if (failure.code === "UPLOAD_EXPIRED") grant = undefined;
            else if (failure.code !== "UPLOAD_NOT_FOUND") throw failure;
          }
        }
        if (!data) {
          if (!grant) {
            const { data: batch } = await mediaRequest<{ data: UploadResult }>(
              path,
              "POST",
              {
                items: [
                  {
                    filename: file.name,
                    sizeBytes: file.size,
                    contentType: file.type,
                    ...(!guest && {
                      purpose: target.purpose,
                      albumId: target.albumId,
                    }),
                  },
                ],
              },
              guest,
            );
            grant = batch.items[0]?.grant;
            if (!grant)
              throw new Error(
                batch.items[0]?.error?.message ??
                  "This file could not be uploaded.",
              );
          }
          update(index, { status: "Uploading" });
          await transfer(file, grant, (percent) => update(index, { percent }));
          data = await finalize(grant);
        }
        update(index, { status: "Validating image", percent: 100 });
        processing.push(
          waitForImage(index, { file, grant }, data).then((outcome) => {
            outcomes[index] = outcome;
          }, failed),
        );
      } catch (failure) {
        failed(failure);
      }
    }
  }
  await Promise.all([transferFiles(), transferFiles()]);
  await Promise.all(processing);
  return outcomes;
}

export async function uploadImage(file: File, target: MediaTarget) {
  let problem = "The file is still processing. Try again shortly.";
  const [result] = await uploadImages([{ file }], target, (_, value) => {
    if (value.error) problem = value.error;
  });
  if (!result || !("id" in result)) throw new Error(problem);
  return result.id;
}

export async function downloadImage(id: string, guestToken?: string) {
  const path = guestToken
    ? `${base}/public/galleries/${guestToken}/photos/${id}/download`
    : `${base}/media/${id}/download`;
  const { data } = await mediaRequest<{ data: DownloadGrant }>(
    path,
    "POST",
    {},
    !!guestToken,
  );
  window.location.assign(data.url);
}

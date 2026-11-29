import "server-only";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { authUnavailable } from "@/server/auth/auth-errors";

function config() {
  const {
    R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY,
    R2_BUCKET,
    R2_FIXTURE_ORIGIN,
  } = process.env;
  const endpoint =
    R2_FIXTURE_ORIGIN === "http://127.0.0.1:3196"
      ? R2_FIXTURE_ORIGIN
      : R2_ACCOUNT_ID && /^[a-f0-9]{32}$/i.test(R2_ACCOUNT_ID)
        ? `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
        : undefined;
  if (!endpoint || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET)
    return;
  return {
    endpoint,
    bucket: R2_BUCKET,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
  };
}

export const privateStorageAvailable = () => Boolean(config());
export const storageTimeout = () => ({
  abortSignal: AbortSignal.timeout(5000),
});
export function privateStorage() {
  const settings = config();
  if (!settings) throw authUnavailable();
  return {
    bucket: settings.bucket,
    client: new S3Client({
      region: "auto",
      credentials: settings.credentials,
      endpoint: settings.endpoint,
      forcePathStyle: true,
      maxAttempts: 2,
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    }),
  };
}

async function withStorage<T>(
  action: (client: S3Client, bucket: string) => Promise<T>,
) {
  const { client, bucket } = privateStorage();
  try {
    return await action(client, bucket);
  } finally {
    client.destroy();
  }
}

export function signUpload(
  key: string,
  contentType: string,
  expiresIn: number,
) {
  return withStorage((client, Bucket) =>
    getSignedUrl(
      client,
      new PutObjectCommand({ Bucket, Key: key, ContentType: contentType }),
      { expiresIn, signableHeaders: new Set(["content-type"]) },
    ),
  );
}

export function signDownload(
  key: string,
  expiresIn: number,
  filename?: string,
) {
  return withStorage((client, Bucket) =>
    getSignedUrl(
      client,
      new GetObjectCommand({
        Bucket,
        Key: key,
        ResponseContentDisposition: filename
          ? `attachment; filename="${filename}"`
          : undefined,
      }),
      { expiresIn },
    ),
  );
}

const missingObject = (error: unknown) =>
  error instanceof Error && ["NotFound", "NoSuchKey"].includes(error.name);

export async function storedSize(key: string) {
  return withStorage(async (client, Bucket) => {
    try {
      return (
        (
          await client.send(
            new HeadObjectCommand({ Bucket, Key: key }),
            storageTimeout(),
          )
        ).ContentLength ?? null
      );
    } catch (error) {
      if (missingObject(error)) return null;
      throw error;
    }
  });
}

export class StoredImageInvalid extends Error {}

export function readStoredImage(key: string, expected: number) {
  return withStorage(async (client, Bucket) => {
    try {
      const response = await client.send(
        new GetObjectCommand({ Bucket, Key: key }),
        storageTimeout(),
      );
      if (!response.Body || response.ContentLength !== expected) {
        await response.Body?.transformToWebStream()
          .cancel()
          .catch(() => {});
        throw new StoredImageInvalid();
      }
      const reader = response.Body.transformToWebStream().getReader();
      const bytes = new Uint8Array(expected);
      let offset = 0;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (offset + value.length > expected) throw new StoredImageInvalid();
          bytes.set(value, offset);
          offset += value.length;
        }
      } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
      if (offset !== expected) throw new StoredImageInvalid();
      return bytes;
    } catch (error) {
      if (missingObject(error)) throw new StoredImageInvalid();
      throw error;
    }
  });
}

export function storeImage(key: string, data: Buffer) {
  return withStorage((client, Bucket) =>
    client.send(
      new PutObjectCommand({
        Bucket,
        Key: key,
        Body: data,
        ContentLength: data.length,
        ContentType: "image/webp",
        CacheControl: "private, no-store",
      }),
      storageTimeout(),
    ),
  );
}

export function removeStoredImage(key: string) {
  return withStorage((client, Bucket) =>
    client.send(
      new DeleteObjectCommand({ Bucket, Key: key }),
      storageTimeout(),
    ),
  );
}

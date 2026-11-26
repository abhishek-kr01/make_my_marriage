import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export function encryptRecoveryToken(
  token: string,
  key: Buffer,
  deliveryId: string,
) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(deliveryId));
  const sealed = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), sealed]).toString(
    "base64url",
  );
}

export function decryptRecoveryToken(
  encoded: string,
  key: Buffer,
  deliveryId: string,
) {
  const sealed = Buffer.from(encoded, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, sealed.subarray(0, 12));
  decipher.setAAD(Buffer.from(deliveryId));
  decipher.setAuthTag(sealed.subarray(12, 28));
  return Buffer.concat([
    decipher.update(sealed.subarray(28)),
    decipher.final(),
  ]).toString("utf8");
}

import "server-only";
import sharp from "sharp";
import { imageTypes } from "@/shared/contracts/media";

export class InvalidImage extends Error {}

export async function normalizeImage(
  bytes: Uint8Array,
  type: string,
  width: number,
  height: number,
  quality = 82,
) {
  if (!imageTypes.some((allowed) => allowed === type)) throw new InvalidImage();
  try {
    const input = sharp(bytes, {
      limitInputPixels: 24_000_000,
      failOn: "error",
    });
    const metadata = await input.metadata();
    if (`image/${metadata.format}` !== type || (metadata.pages ?? 1) !== 1)
      throw new InvalidImage();
    return await input
      .rotate()
      .resize({ width, height, fit: "inside", withoutEnlargement: true })
      .webp({ quality })
      .timeout({ seconds: 4 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw new InvalidImage();
  }
}

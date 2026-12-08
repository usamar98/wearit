import sharp from "sharp";
import type { ImageUtility } from "./fal-contract";

export const utilityFileLimit = 12 * 1024 * 1024;
export type UtilitySource = { width: number; height: number };
export async function inspectUtilitySource(
  bytes: Buffer,
  key: ImageUtility,
): Promise<UtilitySource> {
  if (!bytes.length || bytes.length > utilityFileLimit)
    throw new Error("Use an image up to 12 MB.");
  const maxPixels = key === "image-upscale" ? 1_000_000 : 4_000_000;
  const image = sharp(bytes, {
    limitInputPixels: maxPixels,
    failOn: "warning",
  });
  const meta = await image.metadata();
  if (
    !(meta.format && ["jpeg", "png", "webp"].includes(meta.format)) ||
    (meta.pages ?? 1) !== 1
  )
    throw new Error("Choose one still image.");
  const { width, height } = meta.autoOrient;
  if (
    Math.min(width, height) < 16 ||
    Math.max(width, height) > 4096 ||
    width * height > maxPixels
  )
    throw new Error("Unsupported photo dimensions.");
  // Decode the actual private object before reserving credits. Asset JSON and MIME headers do not establish billable dimensions.
  await image.rotate().raw().toBuffer();
  return { width, height };
}

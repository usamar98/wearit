import sharp from "sharp";
import { ShoppingError } from "./providers";

export async function readForm(request: Request) {
  const maxBytes = 3.5 * 1024 * 1024;
  const reader = request.body?.getReader();
  const type = request.headers.get("content-type") || "";
  if (!reader || !type.startsWith("multipart/form-data;"))
    throw new ShoppingError("Submit the form again.", 400);
  if (Number(request.headers.get("content-length")) > maxBytes)
    throw new ShoppingError("Choose an image under 3 MB.", 413);
  const chunks: Buffer[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBytes) {
        await reader.cancel();
        throw new ShoppingError("Choose an image under 3 MB.", 413);
      }
      chunks.push(Buffer.from(value));
    }
    return await new Response(new Uint8Array(Buffer.concat(chunks)), {
      headers: { "Content-Type": type },
    }).formData();
  } catch (e) {
    if (e instanceof ShoppingError) throw e;
    throw new ShoppingError("The form could not be read. Submit it again.");
  } finally {
    reader.releaseLock();
  }
}
export async function readInspiration(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || file.size === 0 || file.size > 3 * 1024 * 1024)
    throw new ShoppingError("Choose a JPG, PNG or WebP under 3 MB.");
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 24_000_000,
      failOn: "error",
    });
    const meta = await image.metadata();
    if (
      !["jpeg", "png", "webp"].includes(meta.format ?? "") ||
      !meta.width ||
      !meta.height ||
      (meta.pages ?? 1) !== 1
    )
      throw new Error();
    return await image
      .rotate()
      .resize({
        width: 1280,
        height: 1280,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    throw new ShoppingError(
      "That image could not be read. Choose a clear JPG, PNG or WebP up to 24 megapixels.",
    );
  }
}

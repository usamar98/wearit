import sharp from "sharp";
import { adminDb } from "@/lib/platform/server";
import { imageMagic, uuid } from "@/lib/wardrobe/rules";
import {
  bucket,
  check,
  imagePath,
  json,
  member,
  RoomError,
  serveImage,
} from "@/lib/wardrobe/server";

const maxBytes = 4_000_000;
export async function POST(request: Request) {
  return member(request, async (userId) => {
    const purpose = request.headers.get("x-image-purpose");
    if (
      (purpose !== "garment" && purpose !== "portrait") ||
      request.headers.get("x-photo-consent") !== "yes"
    )
      throw new RoomError("Confirm photo permission before uploading.");
    if (
      !request.body ||
      Number(request.headers.get("content-length")) > maxBytes
    )
      throw new RoomError("Choose a JPEG, PNG or WebP under 4 MB.", 413);
    const stream = request.body.getReader();
    const parts: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await stream.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await stream.cancel();
        throw new RoomError("Choose an image under 4 MB.", 413);
      }
      parts.push(value);
    }
    const original = Buffer.concat(parts);
    if (!imageMagic(original))
      throw new RoomError("Choose a JPEG, PNG or WebP image.");
    let image: Buffer;
    try {
      image = await sharp(original, {
        limitInputPixels: 25_000_000,
        failOn: "error",
      })
        .rotate()
        .resize({
          width: 1600,
          height: 2000,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: 86 })
        .toBuffer();
    } catch {
      throw new RoomError(
        "This image could not be read. Choose a photo under 25 megapixels.",
      );
    }
    const id = crypto.randomUUID();
    const path = userId + "/photos/" + id + ".jpg";
    const db = adminDb();
    check(
      (
        await db
          .from("uploaded_images")
          .insert({ id, user_id: userId, purpose, object_path: path })
      ).error,
    );
    const saved = await db.storage
      .from(bucket)
      .upload(path, image, { contentType: "image/jpeg", cacheControl: "0" });
    if (saved.error) {
      await db
        .from("uploaded_images")
        .delete()
        .eq("user_id", userId)
        .eq("id", id);
      check(saved.error);
    }
    return json({ id });
  });
}
export async function GET(request: Request) {
  return member(request, async (userId) => {
    const id = new URL(request.url).searchParams.get("id");
    if (id) return serveImage(await imagePath(userId, uuid.parse(id)));
    const result = await adminDb()
      .from("uploaded_images")
      .select("id,purpose,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    check(result.error);
    return json({ photos: result.data });
  });
}
export async function DELETE(request: Request) {
  return member(request, async (userId) => {
    const id = uuid.parse(new URL(request.url).searchParams.get("id"));
    const path = await imagePath(userId, id);
    const db = adminDb();
    const pending = await db
      .from("tryon_jobs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .in("status", ["created", "submitting", "processing"])
      .or("portrait_id.eq." + id + ",garment_id.eq." + id);
    check(pending.error);
    if (pending.count)
      throw new RoomError(
        "Wait for the active fitting to finish before deleting this photo.",
        409,
      );
    check((await db.storage.from(bucket).remove([path])).error);
    check(
      (
        await db
          .from("uploaded_images")
          .delete()
          .eq("user_id", userId)
          .eq("id", id)
      ).error,
    );
    return json({ ok: true });
  });
}

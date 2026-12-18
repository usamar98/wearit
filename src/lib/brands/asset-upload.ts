import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { PlatformError, type adminDb } from "@/lib/platform/server";
import { inspectStudioVideo, usableClipLength } from "./video-media";

type Db = ReturnType<typeof adminDb>;
type UploadKind = "product" | "logo" | "model" | "video" | "location";

async function prepareMedia(input: Buffer, video: boolean) {
  if (video) {
    let info;
    try { info = inspectStudioVideo(input); }
    catch { throw new PlatformError(400, "Choose a self-contained MP4 video with a readable duration."); }
    if (!usableClipLength(info.durationSeconds, true))
      throw new PlatformError(400, "Upload a motion reference between 3 and 10 seconds.");
    return { bytes: input, extension: "mp4", mime: "video/mp4", metadata: { ...info, purpose: "motion-reference" } };
  }
  const source = sharp(input, { limitInputPixels: 24_000_000, failOn: "error" });
  const meta = await source.metadata().catch(() => null);
  if (!meta || !["jpeg", "png", "webp"].includes(meta.format || "") || (meta.pages || 1) !== 1)
    throw new PlatformError(400, "Choose a single-frame JPG, PNG or WebP.");
  const bytes = await source.rotate()
    .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 92 }).toBuffer().catch(() => {
      throw new PlatformError(400, "Unable to decode this image.");
    });
  return { bytes, extension: "webp", mime: "image/webp", metadata: {} };
}

export async function storeBrandUpload(db: Db, workspace: string, userId: string, kind: UploadKind,
  name: string, input: Buffer) {
  const media = await prepareMedia(input, kind === "video");
  const id = randomUUID();
  const path = workspace + "/originals/" + id + "." + media.extension;
  const bucket = db.storage.from("brand-media");
  const ticket = await bucket.createSignedUploadUrl(path, { upsert: false });
  if (ticket.error || !ticket.data?.token) throw new PlatformError(503, "Private upload authorization is unavailable.");
  const stored = await bucket.uploadToSignedUrl(path, ticket.data.token, media.bytes, {
    contentType: media.mime, upsert: false,
  });
  if (stored.error) throw stored.error;
  const metadata = kind === "location" ? { purpose: "location-reference" } : media.metadata;
  const asset = { id, name, kind: kind === "location" ? "image" as const : kind, approved: true, mime: media.mime, metadata };
  const saved = await db.from("brand_assets").insert({
    ...asset, workspace_id: workspace, storage_path: path,
    metadata: { ...metadata, permission_by: userId, permission_at: new Date().toISOString() },
  });
  if (saved.error) {
    await bucket.remove([path]);
    throw saved.error;
  }
  return { asset, path };
}

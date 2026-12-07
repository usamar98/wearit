import { brandGrowth } from "@/lib/growth/brands";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { PlatformError, verifyOrigin } from "@/lib/platform/server";
import { readForm } from "@/lib/shopping/image";
import {
  brandError,
  limitBrandWrite,
  requireBrandWriter,
} from "@/lib/brands/server";
export async function POST(req: Request) {
  try {
    verifyOrigin(req);
    const workspace = new URL(req.url).searchParams.get("workspace") || "";
    const { db, user } = await requireBrandWriter(workspace);
    await limitBrandWrite(db, workspace, user.id);
    const form = await readForm(req).catch(() => {
      throw new PlatformError(
        400,
        "Choose a single JPG, PNG or WebP under 3 MB.",
      );
    });
    if (form.get("permission") !== "yes")
      throw new PlatformError(
        400,
        "Confirm permission to use this image commercially.",
      );
    const kind = z.enum(["product", "logo", "model"]).parse(form.get("kind"));
    const name = z.string().trim().min(1).max(160).parse(form.get("name"));
    const file = form.get("file");
    if (!(file instanceof File) || !file.size || file.size > 3 * 1024 * 1024)
      throw new PlatformError(400, "Choose an image under 3 MB.");
    const source = sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 24000000,
      failOn: "error",
    });
    const meta = await source.metadata().catch(() => null);
    if (
      !meta ||
      !["jpeg", "png", "webp"].includes(meta.format || "") ||
      (meta.pages || 1) !== 1
    )
      throw new PlatformError(400, "Choose a single-frame JPG, PNG or WebP.");
    const bytes = await source
      .rotate()
      .resize({
        width: 2400,
        height: 2400,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 92 })
      .toBuffer()
      .catch(() => {
        throw new PlatformError(400, "Unable to decode this image.");
      });
    const id = randomUUID(),
      path = workspace + "/originals/" + id + ".webp";
    const bucket = db.storage.from("brand-media");
    const ticket = await bucket.createSignedUploadUrl(path, { upsert: false });
    if (ticket.error || !ticket.data?.token)
      throw new PlatformError(
        503,
        "Private upload authorization is unavailable.",
      );
    const stored = await bucket.uploadToSignedUrl(
      path,
      ticket.data.token,
      bytes,
      {
        contentType: "image/webp",
        upsert: false,
      },
    );
    if (stored.error) throw stored.error;
    const saved = await db.from("brand_assets").insert({
      id,
      workspace_id: workspace,
      name,
      kind,
      mime: "image/webp",
      approved: true,
      storage_path: path,
      metadata: {
        permission_by: user.id,
        permission_at: new Date().toISOString(),
      },
    });
    if (saved.error) {
      await bucket.remove([path]);
      throw saved.error;
    }
    if (kind === "product") await brandGrowth("brand_product_uploaded", id);
    return Response.json(
      { id, name, kind, approved: true, mime: "image/webp" },
      { status: 201 },
    );
  } catch (error) {
    return brandError(error);
  }
}

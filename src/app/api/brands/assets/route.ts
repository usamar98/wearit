import { brandGrowth } from "@/lib/growth/brands";
import { z } from "zod";
import { PlatformError, verifyOrigin } from "@/lib/platform/server";
import { readForm } from "@/lib/shopping/image";
import { storeBrandUpload } from "@/lib/brands/asset-upload";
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
        "Choose a single image or MP4 up to 3 MB.",
      );
    });
    if (form.get("permission") !== "yes")
      throw new PlatformError(
        400,
        "Confirm permission to use this file commercially.",
      );
    const kind = z.enum(["product", "logo", "model", "video"]).parse(form.get("kind"));
    const name = z.string().trim().min(1).max(160).parse(form.get("name"));
    const file = form.get("file");
    if (!(file instanceof File) || !file.size || file.size > 3 * 1024 * 1024)
      throw new PlatformError(400, "Choose a file up to 3 MB.");
    const { asset } = await storeBrandUpload(db, workspace, user.id, kind, name, Buffer.from(await file.arrayBuffer()));
    if (kind === "product") await brandGrowth("brand_product_uploaded", asset.id);
    return Response.json(asset, { status: 201 });
  } catch (error) {
    return brandError(error);
  }
}

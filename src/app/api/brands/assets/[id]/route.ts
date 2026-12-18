import { z } from "zod";
import { isUgcModel } from "@/lib/brands/fashion-studio";
import { outputReviewCommand } from "@/lib/brands/fal-contract";
import { PlatformError, verifyOrigin } from "@/lib/platform/server";
import {
  brandError,
  limitBrandWrite,
  requireBrandWorkspace,
  requireBrandWriter,
  readBrandJson,
} from "@/lib/brands/server";
type Context = { params: Promise<{ id: string }> };
async function asset(req: Request, ctx: Context) {
  const workspace = new URL(req.url).searchParams.get("workspace") || "";
  const { db, user } = await (
    req.method === "GET" ? requireBrandWorkspace : requireBrandWriter
  )(workspace);
  const id = z.uuid().parse((await ctx.params).id);
  const { data, error } = await db
    .from("brand_assets")
    .select("id,storage_path,kind,mime,approved,metadata")
    .eq("workspace_id", workspace)
    .eq("id", id)
    .maybeSingle();
  if (error || !data || !data.storage_path.startsWith(workspace + "/")) throw new PlatformError(404, "Asset unavailable.");
  return { workspace, user, db, data };
}
export async function GET(req: Request, ctx: Context) {
  try {
    const { db, data } = await asset(req, ctx);
    const download = new URL(req.url).searchParams.has("download");
    if (download && !data.approved)
      throw new PlatformError(409, "Approve the result before downloading.");
    const { data: signed, error } = await db.storage
      .from("brand-media")
      .createSignedUrl(data.storage_path, 90, { download });
    if (error || !signed)
      throw new PlatformError(503, "Media temporarily unavailable.");
    return new Response(null, {
      status: 307,
      headers: {
        location: signed.signedUrl,
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (e) {
    return brandError(e);
  }
}
export async function PATCH(req: Request, ctx: Context) {
  try {
    verifyOrigin(req);
    const { db, data, user, workspace } = await asset(req, ctx);
    await limitBrandWrite(db, workspace, user.id);
    if (data.kind === "image" || data.kind === "video") {
      const body = req.body ? await readBrandJson(req, 3000) : { action: "approve" };
      const subtitles = z.object({
        action: z.literal("subtitles"),
        text: z.string().trim().max(320).regex(/[\p{L}\p{N}]/u).transform(value => value.replace(/\s+/gu," ")),
      }).strict().safeParse(body);
      if (subtitles.success) {
        if (data.kind !== "video" || !isUgcModel(data.metadata?.model))
          throw new PlatformError(400, "Choose a spoken ad to edit its subtitles.");
        const subtitleText = subtitles.data.text;
        const { error } = await db.from("brand_assets")
          .update({ metadata: { ...data.metadata, subtitleText } })
          .eq("workspace_id", workspace).eq("id", data.id).select("id").single();
        if (error) throw new PlatformError(503, "Subtitles could not be saved.");
        return Response.json({ subtitleText }, { headers: { "Cache-Control": "private, no-store" } });
      }
      const command = outputReviewCommand.parse(body);
      const { data: updated, error } = await db.rpc("brand_review_output", {
        p_workspace: workspace,
        p_asset: data.id,
        p_user: user.id,
        p_action: command.action,
        p_category: command.action === "flag" ? command.category : null,
        p_note: command.action === "flag" ? command.note : null,
        p_review_id: command.action === "resolve" ? command.reviewId : null,
      });
      if (error) {
        if (error.message.includes("Review"))
          throw new PlatformError(
            409,
            "Review the current garment issue in the studio before approving.",
          );
        throw new PlatformError(503, "The garment review could not be saved.");
      }
      return Response.json(updated, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    if (req.body)
      throw new PlatformError(
        400,
        "Garment reports apply to generated photographs and videos.",
      );
    const { error } = await db
      .from("brand_assets")
      .update({ approved: true })
      .eq("id", data.id)
      .eq("workspace_id", workspace);
    if (error) throw error;
    return Response.json({ approved: true });
  } catch (e) {
    return brandError(e);
  }
}
export async function DELETE(req: Request, ctx: Context) {
  try {
    verifyOrigin(req);
    const workspace = new URL(req.url).searchParams.get("workspace") || "";
    const { db, user } = await requireBrandWriter(workspace);
    await limitBrandWrite(db, workspace, user.id);
    const id = z.uuid().parse((await ctx.params).id);
    const deleted = await db.rpc("brand_detach_asset", {
      p_workspace: workspace,
      p_asset: id,
      p_user: user.id,
    });
    if (deleted.error)
      throw new PlatformError(409, "Could not detach this asset.");
    const bucket = db.storage.from("brand-media");
    if (deleted.data) {
      const removed = await bucket.remove([deleted.data]);
      if (removed.error)
        throw new PlatformError(503, "Storage removal failed. Retry deletion.");
      const { error } = await db
        .from("brand_media_removals")
        .delete()
        .eq("workspace_id", workspace)
        .eq("asset_id", id);
      if (error) throw error;
    }
    return Response.json({ deleted: true });
  } catch (e) {
    return brandError(e);
  }
}

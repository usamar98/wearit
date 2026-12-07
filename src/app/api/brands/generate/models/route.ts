import { z } from "zod";
import { PlatformError, verifyOrigin } from "@/lib/platform/server";
import {
  brandError,
  limitBrandWrite,
  readBrandJson,
  requireBrandWorkspace,
} from "@/lib/brands/server";
import { profileSchema } from "@/lib/brands/fal-contract";

const bodySchema = z
  .object({
    workspaceId: z.uuid(),
    assetId: z.uuid(),
    rightsConfirmed: z.literal(true),
    profile: profileSchema,
  })
  .strict();
export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const input = bodySchema.parse(await readBrandJson(request, 4000));
    const context = await requireBrandWorkspace(input.workspaceId);
    if (!["owner", "editor"].includes(context.role))
      throw new PlatformError(403, "Editing access is required.");
    await limitBrandWrite(context.db, input.workspaceId, context.user.id);
    const read = await context.db
      .from("brand_assets")
      .select("id,kind,mime,approved,metadata")
      .eq("workspace_id", input.workspaceId)
      .eq("id", input.assetId)
      .maybeSingle();
    const asset = read.data;
    if (read.error)
      throw new PlatformError(503, "Model library is temporarily unavailable.");
    if (
      !asset?.approved ||
      !asset.mime.startsWith("image/") ||
      !(
        asset.kind === "model" ||
        (asset.kind === "image" && asset.metadata?.syntheticModel === true)
      )
    )
      throw new PlatformError(
        400,
        "Choose an authorized model upload or approved synthetic-model photograph.",
      );
    const update = await context.db
      .from("brand_assets")
      .update({
        metadata: {
          ...asset.metadata,
          modelProfile: input.profile,
          modelProfileApprovedBy: context.user.id,
          modelProfileApprovedAt: new Date().toISOString(),
        },
      })
      .eq("workspace_id", input.workspaceId)
      .eq("id", input.assetId)
      .eq("approved", true)
      .select("id")
      .maybeSingle();
    if (update.error || !update.data)
      throw new PlatformError(
        409,
        "Could not save these preferences. Refresh the model library.",
      );
    return Response.json(
      { profile: input.profile },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return brandError(error);
  }
}

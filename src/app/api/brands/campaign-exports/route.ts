import { z } from "zod";
import {
  requireBrandWorkspace,
  requireBrandWriter,
  limitBrandWrite,
  readBrandJson,
  brandError,
} from "@/lib/brands/server";
import { verifyOrigin, PlatformError } from "@/lib/platform/server";

const scope = z.object({ workspace: z.uuid(), campaign: z.uuid() });
const receipt = scope.extend({
  id: z.uuid(),
  revision: z.string().regex(/^"[0-9a-f]{64}"$/),
});
export async function GET(request: Request) {
  try {
    const input = scope.parse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    const { db } = await requireBrandWorkspace(input.workspace);
    const result = await db
      .from("brand_campaign_exports")
      .select("id,revision_hash,created_at")
      .eq("workspace_id", input.workspace)
      .eq("campaign_id", input.campaign)
      .order("created_at", { ascending: false })
      .limit(10);
    if (result.error)
      throw new PlatformError(503, "Export history is unavailable.");
    return Response.json(
      { history: result.data },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return brandError(error);
  }
}
export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const input = receipt.parse(await readBrandJson(request, 1024));
    const { db, user } = await requireBrandWriter(input.workspace);
    await limitBrandWrite(db, input.workspace, user.id);
    const result = await db
      .from("brand_campaign_exports")
      .upsert(
        {
          id: input.id,
          workspace_id: input.workspace,
          campaign_id: input.campaign,
          revision_hash: input.revision.slice(1, -1),
        },
        { onConflict: "id", ignoreDuplicates: true },
      );
    if (result.error)
      throw new PlatformError(
        result.error.code === "23503" ? 404 : 503,
        "The export could not be recorded.",
      );
    return new Response(null, { status: 204 });
  } catch (error) {
    return brandError(error);
  }
}

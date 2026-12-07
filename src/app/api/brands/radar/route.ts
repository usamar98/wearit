import {
  brandError,
  limitBrandWrite,
  readBrandJson,
  requireBrandWorkspace,
} from "@/lib/brands/server";
import {
  mutateRadar,
  radarActions,
  radarDashboard,
} from "@/lib/brands/radar-server";
import { verifyOrigin } from "@/lib/platform/server";
import { brandGrowth } from "@/lib/growth/brands";

const headers = { "Cache-Control": "private, no-store" };
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const ctx = await requireBrandWorkspace(params.get("workspace") || "");
    return Response.json(await radarDashboard(ctx, params), { headers });
  } catch (e) {
    return brandError(e);
  }
}
export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const ctx = await requireBrandWorkspace(
      new URL(request.url).searchParams.get("workspace") || "",
    );
    await limitBrandWrite(ctx.db, ctx.workspace.id, ctx.user.id);
    const parsed = radarActions.parse(await readBrandJson(request, 12000));
    const result = await mutateRadar(ctx, parsed);
    if (
      parsed.action === "research" &&
      ["search", "advertiserAds", "advertisers"].includes(parsed.input.mode)
    )
      await brandGrowth("brand_ad_search_performed", parsed.key);
    return Response.json(result, { headers });
  } catch (e) {
    return brandError(e);
  }
}

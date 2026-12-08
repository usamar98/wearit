import { createHash } from "node:crypto";
import { z } from "zod";
import { approvedPackage } from "@/lib/brands/campaign-package";
import { campaignPackageSetupMessage, readCampaignPackage } from "@/lib/brands/campaign-package-server";
import { readMemberWallet } from "@/lib/brands/credits";
import { brandError, requireBrandWriter } from "@/lib/brands/server";
import { PlatformError } from "@/lib/platform/server";

export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    const workspace = z.uuid().parse(query.get("workspace"));
    const campaign = z.uuid().parse(query.get("campaign"));
    const context = await requireBrandWriter(workspace);
    const wallet = await readMemberWallet(context.workspace.owner_id, context.role, context.user);
    if (wallet.plan !== "pro" && wallet.plan !== "max")
      throw new PlatformError(403, "Campaign ZIP downloads require an active business plan with ZIP exports.");

    const snapshot = await readCampaignPackage(workspace, campaign);
    if (!snapshot) throw new PlatformError(503, campaignPackageSetupMessage);
    const record = approvedPackage(snapshot);
    if (!record.planner?.approvedAt && !record.assets.length && !record.designs.length)
      throw new PlatformError(409, "Approve a campaign asset or design before downloading.");
    // The package RPC intentionally returns only product and campaign metadata.
    // Include submitted dialogue for approved clips in this snapshot.
    const clips = record.assets.filter(asset => asset.kind === "video");
    for (let offset = 0; offset < clips.length; offset += 100) {
      const batch = clips.slice(offset, offset + 100);
      const { data, error } = await context.db.from("brand_assets").select("id,metadata")
        .eq("workspace_id", workspace).eq("approved", true)
        .in("id", batch.map(clip => clip.id));
      if (error) throw new PlatformError(503, "Campaign scripts could not be loaded. Please retry.");
      const scripts = new Map(data
        .filter(row => row.metadata?.model === "talking-ad" || row.metadata?.model === "video-fashion-film-audio")
        .map(row => [row.id, row.metadata?.script]));
      for (const clip of batch) {
        const script = scripts.get(clip.id);
        if (typeof script === "string" && script.trim()) clip.metadata = { ...clip.metadata, script: script.slice(0, 200) };
      }
    }
    const tag = '"' + createHash("sha256").update(JSON.stringify(record)).digest("hex") + '"';
    const headers = {
      ETag: tag,
      "X-Campaign-Revision": tag,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    };
    const expected = request.headers.get("if-match");
    if (expected && expected !== tag)
      throw new PlatformError(412, "The campaign changed during export. Download it again to include the current approvals.");
    return expected ? new Response(null, { status: 204, headers }) : Response.json(record, { headers });
  } catch (error) {
    return brandError(error);
  }
}

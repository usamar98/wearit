import { createHash } from "node:crypto";
import { z } from "zod";
import { isUgcModel } from "@/lib/brands/fashion-studio";
import { approvedPackage } from "@/lib/brands/campaign-package";
import { completeMicroPack, hasApprovedPackPhoto, microPackStatus } from "@/lib/brands/micro-pack";
import { isMicroLook } from "@/lib/brands/micro-look";
import { campaignPackageSetupMessage, readCampaignPackage } from "@/lib/brands/campaign-package-server";
import { readMemberWallet } from "@/lib/brands/credits";
import { brandError, requireBrandWriter } from "@/lib/brands/server";
import { PlatformError } from "@/lib/platform/server";

export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    const workspace = z.uuid().parse(query.get("workspace"));
    const campaign = z.uuid().parse(query.get("campaign"));
    const mode = z.enum(["status", "complete"]).nullable().parse(query.get("pack"));
    const photo = mode ? z.uuid().parse(query.get("photo")) : undefined;
    const video = mode ? z.uuid().optional().parse(query.get("video") ?? undefined) : undefined;
    const context = await requireBrandWriter(workspace);
    const wallet = await readMemberWallet(context.workspace.owner_id, context.role, context.user);
    if (wallet.plan !== "pro" && wallet.plan !== "max")
      throw new PlatformError(403, "Campaign ZIP downloads require an active business plan with ZIP exports.");

    let primaryRevision = 0;
    if (mode === "status") {
      // Read the optimistic lock before inspecting occupied design slots. A concurrent
      // editor saving after this point will cause our subsequent save to reject.
      const { data, error } = await context.db.from("brand_campaigns").select("revision")
        .eq("workspace_id", workspace).eq("id", campaign).maybeSingle();
      if (error) throw new PlatformError(503, "The campaign revision could not be loaded. Please retry.");
      if (!data) throw new PlatformError(404, "Campaign unavailable.");
      primaryRevision = data.revision;
    }
    const snapshot = await readCampaignPackage(workspace, campaign);
    if (!snapshot) throw new PlatformError(503, campaignPackageSetupMessage);
    if (photo && !hasApprovedPackPhoto(snapshot, photo))
      throw new PlatformError(409, "The approved look changed. Reload this campaign before preparing the pack.");
    let record = approvedPackage(snapshot);
    if (!record.planner?.approvedAt && !record.assets.length && !record.designs.length)
      throw new PlatformError(409, "Approve a campaign asset or design before downloading.");
    // The package RPC intentionally returns only product and campaign metadata.
    // Include submitted dialogue for approved clips in this snapshot.
    const references = record.assets.filter(asset => asset.kind === "video" || asset.id === photo);
    for (let offset = 0; offset < references.length; offset += 100) {
      const batch = references.slice(offset, offset + 100);
      const { data, error } = await context.db.from("brand_assets").select("id,metadata")
        .eq("workspace_id", workspace).eq("approved", true)
        .in("id", batch.map(clip => clip.id));
      if (error) throw new PlatformError(503, "Campaign media could not be loaded. Please retry.");
      const metadata = new Map(data.map(row => [row.id, row.metadata]));
      for (const asset of batch) {
        const info = metadata.get(asset.id);
        if (asset.id === photo) {
          if (!isMicroLook({ ...asset, metadata: info }))
            throw new PlatformError(409, "Select an approved on-model photograph for this ad pack.");
          continue;
        }
        if (photo && typeof info?.sourceId === "string") asset.metadata = { ...asset.metadata, sourceId: info.sourceId };
        if (isUgcModel(info?.model) && typeof info.script === "string" && info.script.trim())
          asset.metadata = { ...asset.metadata, script: info.script.slice(0, 200) };
      }
    }
    if (photo && mode === "status") {
      // Include occupied draft slots for planning, but only approved media can be reused.
      return Response.json(microPackStatus({ ...record, designs: snapshot.designs }, photo, primaryRevision), {
        headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" },
      });
    }
    if (photo && mode === "complete") {
      const pack = completeMicroPack(record, photo, video);
      if (!pack) throw new PlatformError(409, "The image ad, carousel and video must use the same approved look before downloading.");
      record = pack;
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

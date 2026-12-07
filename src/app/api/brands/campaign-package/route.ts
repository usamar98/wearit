import { createHash } from "node:crypto";
import { z } from "zod";
import { approvedPackage } from "@/lib/brands/campaign-package";
import { campaignPackageSetupMessage, readCampaignPackage } from "@/lib/brands/campaign-package-server";
import { readBrandWallet } from "@/lib/brands/credits";
import { brandError, requireBrandWriter } from "@/lib/brands/server";
import { PlatformError } from "@/lib/platform/server";

export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    const workspace = z.uuid().parse(query.get("workspace"));
    const campaign = z.uuid().parse(query.get("campaign"));
    const { user } = await requireBrandWriter(workspace);
    const wallet = await readBrandWallet(workspace, user);
    if (wallet.plan !== "pro" && wallet.plan !== "max")
      throw new PlatformError(403, "Campaign ZIP downloads require an active business plan with ZIP exports.");

    const snapshot = await readCampaignPackage(workspace, campaign);
    if (!snapshot) throw new PlatformError(503, campaignPackageSetupMessage);
    const record = approvedPackage(snapshot);
    if (!record.assets.length && !record.designs.length)
      throw new PlatformError(409, "Approve a campaign asset or design before downloading.");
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

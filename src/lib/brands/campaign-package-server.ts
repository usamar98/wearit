import "server-only";
import { adminDb, PlatformError } from "@/lib/platform/server";
import type { CampaignPackage } from "./campaign-package";

export async function readCampaignPackage(workspace: string, campaign: string) {
  const { data, error } = await adminDb().rpc("brand_campaign_package", {
    p_workspace: workspace,
    p_campaign: campaign,
  });
  if (error) throw new PlatformError(503, "The campaign files could not be loaded.");
  if (!data) throw new PlatformError(404, "Campaign unavailable.");
  return data as CampaignPackage;
}

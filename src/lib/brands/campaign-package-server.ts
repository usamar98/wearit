import "server-only";
import { adminDb, PlatformError } from "@/lib/platform/server";
import type { CampaignPackage } from "./campaign-package";

export const campaignPackageSetupMessage = "Campaign ZIP downloads will be available after the Campaign Builder database update.";

export async function readCampaignPackage(workspace: string, campaign: string) {
  const { data, error } = await adminDb().rpc("brand_campaign_package", {
    p_workspace: workspace,
    p_campaign: campaign,
  });
  if (error) {
    if (error.code === "PGRST202" ||
      (error.code === "42883" && /\bbrand_campaign_package\b/i.test(error.message))) {
      return null;
    }
    throw new PlatformError(503, "The campaign files could not be loaded.");
  }
  if (!data) throw new PlatformError(404, "Campaign unavailable.");
  return data as CampaignPackage;
}

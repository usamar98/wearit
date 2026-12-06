import { unstable_cache } from "next/cache";
import { isCampaignId, type CampaignId } from "@/lib/campaigns";
import { adminDb } from "./server";
export const getCampaign = unstable_cache(
  async (): Promise<CampaignId> => {
    const fallback = isCampaignId(process.env.SEASONAL_CAMPAIGN)
      ? process.env.SEASONAL_CAMPAIGN
      : "winter-2026";
    if (
      !process.env.SUPABASE_SECRET_KEY ||
      !process.env.NEXT_PUBLIC_SUPABASE_URL
    )
      return fallback;
    const { data } = await adminDb()
      .from("app_settings")
      .select("value")
      .eq("key", "active_campaign")
      .maybeSingle();
    return isCampaignId(data?.value) ? data.value : fallback;
  },
  ["wearit-active-campaign"],
  { revalidate: 60, tags: ["wearit-campaign"] },
);

export const browserEvents = [
  "landing_visit",
  "tool_result",
  "search_started",
  "search_completed",
  "tryon_started",
  "tryon_completed",
  "outfit_builder_used",
  "outfit_saved",
  "outfit_shared",
  "brand_campaign_exported",
] as const;
export type BrowserEvent = (typeof browserEvents)[number];
export const channels = ["organic", "campaign", "referral", "direct"] as const;
export function entryChannel(
  referrer: string,
  campaign: boolean,
  site: string,
) {
  if (campaign) return "campaign";
  try {
    const ref = new URL(referrer);
    if (ref.origin === site) return "direct";
    const host = ref.hostname.toLowerCase().replace(/^www\./, "");
    if (
      [
        "bing.com",
        "duckduckgo.com",
        "search.yahoo.com",
        "ecosia.org",
        "search.brave.com",
        "google.com",
        "google.co.uk",
        "google.ca",
        "google.com.au",
        "google.com.pk",
        "google.de",
        "google.fr",
        "google.co.in",
      ].includes(host)
    )
      return "organic";
    return "referral";
  } catch {
    return "direct";
  }
}
export const growthEnabled =
  process.env.NEXT_PUBLIC_GROWTH_ANALYTICS_ENABLED === "true";

import { externalId, radarCountries } from "./radar";
import { socialCampaigns } from "./public-social-ad-records";

export const publicMarkets = radarCountries;
export type PublicMarket = keyof typeof publicMarkets;

export function publicMarket(value: unknown): PublicMarket {
  return typeof value === "string" && Object.hasOwn(publicMarkets, value)
    ? (value as PublicMarket)
    : "ALL";
}

export function publicAdRecord(input: string) {
  let url: URL;
  try { url = new URL(input); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const path = url.pathname.replace(/\/$/, "");
  if (url.hostname === "adlibrary.api.bingads.microsoft.com") {
    const id = path.match(/^\/api\/v1\/Ads\/(\d{1,32})$/)?.[1];
    if (id) return { label: "Microsoft ad " + id, href: "https://adlibrary.api.bingads.microsoft.com/api/v1/Ads/" + id };
  }
  if (["www.youtube.com", "youtube.com"].includes(url.hostname) && path === "/watch") {
    const id = url.searchParams.get("v");
    if (id && /^[\w-]{11}$/.test(id)) return { label: "YouTube video " + id, href: "https://www.youtube.com/watch?v=" + id };
  }
  if (["www.facebook.com", "facebook.com", "m.facebook.com"].includes(url.hostname) && path === "/ads/library") {
    const id = externalId(url.searchParams.get("id"));
    if (id) return { label: "Meta ad " + id, href: "https://www.facebook.com/ads/library/?id=" + id };
  }
  if (url.hostname === "library.tiktok.com" && path === "/ads/detail") {
    const id = externalId(url.searchParams.get("ad_id"));
    if (id) return { label: "TikTok ad " + id, href: "https://library.tiktok.com/ads/detail/?ad_id=" + id };
  }
  const campaign = socialCampaigns.find(record => {
    const source = new URL(record.source);
    return source.origin === url.origin && source.pathname === path;
  });
  if (campaign) return { label: `${campaign.advertiser} ${campaign.platform} campaign`, href: campaign.source };
  return null;
}

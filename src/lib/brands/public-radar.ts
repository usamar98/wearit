import { externalId, radarCountries, tiktokCountries } from "./radar";

export const publicMarkets = radarCountries;
export type PublicMarket = keyof typeof publicMarkets;

export function publicMarket(value: unknown): PublicMarket {
  return typeof value === "string" && Object.hasOwn(publicMarkets, value)
    ? (value as PublicMarket)
    : "ALL";
}

export function librarySearch(query: string, market: PublicMarket) {
  const meta = new URL("https://www.facebook.com/ads/library/");
  meta.search = new URLSearchParams({
    active_status: "active", ad_type: "all", country: market,
    search_type: "keyword_unordered", q: query,
  }).toString();
  const tiktok = new URL("https://library.tiktok.com/ads");
  tiktok.search = new URLSearchParams({
    region: market === "ALL" ? "all" : market, query_type: "1", adv_name: query,
  }).toString();
  return {
    meta: meta.href,
    tiktok: market === "GB" || tiktokCountries.includes(market) ? tiktok.href : null,
    workspace: "/brands/intelligence/ads?" + new URLSearchParams({ q: query, country: market }),
  };
}

export function publicAdRecord(input: string) {
  let url: URL;
  try { url = new URL(input); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  const path = url.pathname.replace(/\/$/, "");
  if (["www.facebook.com", "facebook.com", "m.facebook.com"].includes(url.hostname) && path === "/ads/library") {
    const id = externalId(url.searchParams.get("id"));
    if (id) return { label: "Meta ad " + id, href: "https://www.facebook.com/ads/library/?id=" + id };
  }
  if (url.hostname === "library.tiktok.com" && path === "/ads/detail") {
    const id = externalId(url.searchParams.get("ad_id"));
    if (id) return { label: "TikTok ad " + id, href: "https://library.tiktok.com/ads/detail/?ad_id=" + id };
  }
  return null;
}

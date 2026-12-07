import { searchMicrosoftAdLibrary, supportsMicrosoftMarket } from "./microsoft-ad-library";
import { searchPublicAdIndex } from "./public-ad-index";
import { searchSocialAds, socialLibraries } from "./public-ad-provider";
import { tiktokCountries, type RadarPlatform } from "./radar";
import type { PublicMarket } from "./public-radar";
import type { PublicAdCreative, PublicAdSearchResult } from "./public-ad-types";

export class SearchThrottled extends Error {}
export class AdSourcesUnavailable extends Error {}

type SourceQuery = { name: string; paid: boolean; search: () => Promise<PublicAdCreative[]> };
const cache = new Map<string, { expires: number; result: Promise<PublicAdCreative[]> }>();
const minute = 60_000;
const windows = { paid: { since: 0, count: 0 }, free: { since: 0, count: 0 } };

function runSource(source: SourceQuery, query: string, country: PublicMarket) {
  const key = JSON.stringify([source.name, country, query.toLowerCase()]);
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && cached.expires > now) return cached.result;
  const window = source.paid ? windows.paid : windows.free;
  if (now >= window.since + minute) {
    window.since = now;
    window.count = 0;
  }
  if (window.count >= (source.paid ? 12 : 60)) throw new SearchThrottled();
  window.count++;
  if (cache.size >= 256) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  const result = source.search().catch((error: unknown) => {
    cache.delete(key);
    throw error;
  });
  cache.set(key, { expires: now + 5 * minute, result });
  return result;
}

export async function searchPublicAds(query: string, country: PublicMarket): Promise<PublicAdSearchResult> {
  const sources: SourceQuery[] = [];
  const archive = searchPublicAdIndex(query, country);
  if (supportsMicrosoftMarket(country)) {
    sources.push({ name: "Microsoft Ad Library", paid: false, search: () => searchMicrosoftAdLibrary(query, country) });
  }
  // An anonymous search may only spend from the operator's dedicated public prepaid account.
  const key = process.env.ADRADAR_PUBLIC_SCRAPECREATORS_KEY?.trim();
  if (key && key !== process.env.SCRAPECREATORS_API_KEY?.trim()) {
    const platforms: RadarPlatform[] = tiktokCountries.includes(country) ? ["meta", "tiktok"] : ["meta"];
    for (const platform of platforms) {
      sources.push({ name: socialLibraries[platform], paid: true, search: () => searchSocialAds(platform, query, country, key) });
    }
  }
  const settled = await Promise.allSettled(sources.map(async (source) => runSource(source, query, country)));
  const live: PublicAdCreative[] = [];
  const unavailableSources: string[] = [];
  for (const [index, result] of settled.entries()) {
    if (result.status === "fulfilled") live.push(...result.value);
    else unavailableSources.push(sources[index].name);
  }
  if (sources.length && unavailableSources.length === sources.length && !archive.length) {
    if (settled.every(result => result.status === "rejected" && result.reason instanceof SearchThrottled)) throw new SearchThrottled();
    throw new AdSourcesUnavailable();
  }
  const ads = [...new Map([...archive, ...live].map(ad => [ad.source, ad])).values()]
    .sort((a, b) => Number(!!b.media) - Number(!!a.media) || Number(b.provenance === "live") - Number(a.provenance === "live"))
    .slice(0, 36);
  const hasLive = ads.some(ad => ad.provenance === "live");
  const hasArchive = ads.some(ad => ad.provenance === "archive");
  const coverage = hasArchive ? (hasLive ? "mixed" : "archive") : (hasLive || settled.some(r => r.status === "fulfilled") ? "live" : "archive");
  return { ads, coverage, unavailableSources };
}

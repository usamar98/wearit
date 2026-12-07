import { externalId, object } from "./radar";
import { readRadarJson } from "./radar-provider";
import type { PublicAdCreative, PublicAdMedia } from "./public-ad-types";
import type { PublicMarket } from "./public-radar";

// Microsoft uses its own numeric identifiers for the market where an ad was shown.
// https://learn.microsoft.com/advertising/guides/ad-library-api#country
const impressionCountries: Partial<Record<PublicMarket, number>> = {
  AT: 10, BE: 14, FI: 65, FR: 66, DE: 72, IE: 92, IT: 93, NL: 129, ES: 170, SE: 175,
};
const library = "https://adlibrary.api.bingads.microsoft.com/api/v1/Ads";

export function supportsMicrosoftMarket(country: PublicMarket) {
  return country === "ALL" || Object.hasOwn(impressionCountries, country);
}

// The API supplies both Bing-hosted assets and retailer CDN URLs. The browser
// displays these directly. The application never fetches an advertiser's URL.
function creativeMedia(assetJson: unknown): PublicAdMedia | null {
  if (typeof assetJson !== "string" || !assetJson || assetJson.length > 100_000) return null;
  let assets: unknown;
  try {
    assets = JSON.parse(assetJson);
  } catch {
    return null;
  }
  if (!Array.isArray(assets)) return null;
  let image: string | undefined;
  let video: string | undefined;
  for (const entry of assets.slice(0, 40)) {
    const { AssetType: type, AssetUrl: value } = object(entry);
    if ((type !== "Image" && type !== "Video") || typeof value !== "string" || value.length > 4096) continue;
    const url = URL.parse(value);
    if (!url || url.protocol !== "https:" || url.port || url.username || url.password) continue;
    if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(url.hostname) ||
        /\.(?:localhost|local|internal|test|example|invalid|lan)$/i.test(url.hostname)) continue;
    if (type === "Image") image ??= url.href;
    if (type === "Video") video ??= url.href;
  }
  if (video) return { kind: "video", url: video, ...(image && { poster: image }) };
  return image ? { kind: "image", url: image } : null;
}

export function normalizeMicrosoftAds(payload: unknown): PublicAdCreative[] {
  const { value } = object(payload);
  if (!Array.isArray(value)) throw new Error("Invalid Microsoft Ad Library response.");
  const ads = new Map<string, PublicAdCreative>();
  for (const row of value.slice(0, 24)) {
    const ad = object(row);
    const id = externalId(ad.AdId);
    if (!id || ads.has(id)) continue;
    const media = creativeMedia(ad.AssetJson);
    const copy = [ad.Title, ad.Description].filter((field): field is string =>
      typeof field === "string" && !!field.trim()).join(" · ").slice(0, 650);
    if (!media && !copy) continue;
    ads.set(id, {
      id: "microsoft-" + id,
      platform: "Microsoft Ad Library",
      advertiser: typeof ad.AdvertiserName === "string" ? ad.AdvertiserName.slice(0, 180) : null,
      copy: copy || null,
      source: library + "/" + id,
      provenance: "live",
      media,
    });
  }
  return [...ads.values()].sort((a, b) => Number(!!b.media) - Number(!!a.media));
}

export async function searchMicrosoftAdLibrary(query: string, country: PublicMarket): Promise<PublicAdCreative[]> {
  if (!supportsMicrosoftMarket(country)) return [];
  const url = new URL(library);
  const end = new Date();
  const start = new Date(end.getTime() - 90 * 86400_000);
  // An explicit date window bounds archive work for anonymous API searches.
  url.search = new URLSearchParams({
    searchText: query, top: "12", startDate: start.toISOString().slice(0, 10), endDate: end.toISOString().slice(0, 10),
  }).toString();
  if (country !== "ALL") url.searchParams.set("countryCodes", String(impressionCountries[country]));
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    next: { revalidate: 900 },
  });
  if (!response.ok) throw new Error("Microsoft Ad Library is temporarily unavailable.");
  return normalizeMicrosoftAds(await readRadarJson(response, 1_500_000));
}

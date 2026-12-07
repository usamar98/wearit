import { normalizeMeta, normalizeTikTok, object, type RadarPlatform } from "./radar";
import { providerRequest, readRadarJson, researchSchema } from "./radar-provider";
import type { PublicMarket } from "./public-radar";
import type { PublicAdCreative, PublicAdMedia } from "./public-ad-types";

export const socialLibraries = { meta: "Meta Ad Library", tiktok: "TikTok Ad Library" } as const;
const mediaDomains = {
  meta: ["fbcdn.net", "cdninstagram.com"],
  tiktok: ["tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com", "tiktokv.com"],
};

function mediaUrl(platform: RadarPlatform, input: unknown) {
  if (typeof input !== "string" || input.length > 8192) return;
  try {
    const url = new URL(input);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return;
    const cdn = mediaDomains[platform].some(domain =>
      url.hostname === domain || url.hostname.endsWith("." + domain));
    const library = platform === "tiktok" && url.hostname === "library.tiktok.com" && url.pathname.startsWith("/api/v1/cdn/");
    if (cdn || library) return url.href;
  } catch {
    // The source sometimes omits a file or returns a malformed signed URL.
  }
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value.slice(0, 30) : [];
}

function adMedia(platform: RadarPlatform, row: Record<string, unknown>): PublicAdMedia | null {
  const snapshot = object(row.snapshot);
  const cards = list(snapshot.cards);
  const videos = platform === "meta"
    ? [...list(snapshot.videos), ...cards]
    : [...list(row.videos), row.video_info];
  let firstPoster: string | undefined;
  for (const item of videos) {
    const video = object(item);
    const poster = mediaUrl(platform, video.video_preview_image_url) ?? mediaUrl(platform, video.cover_img);
    firstPoster ??= poster;
    const url = mediaUrl(platform, video.video_hd_url) ?? mediaUrl(platform, video.video_sd_url) ?? mediaUrl(platform, video.video_url);
    if (url) return { kind: "video", url, ...(poster && { poster }) };
  }
  const images = platform === "meta" ? [...list(snapshot.images), ...cards] : list(row.image_urls);
  for (const item of images) {
    const image = object(item);
    const url = mediaUrl(platform, image.resized_image_url) ?? mediaUrl(platform, image.original_image_url)
      ?? mediaUrl(platform, image.image_url) ?? mediaUrl(platform, item);
    if (url) return { kind: "image", url };
  }
  return firstPoster ? { kind: "image", url: firstPoster } : null;
}

export function normalizePublicAds(platform: RadarPlatform, raw: unknown): PublicAdCreative[] {
  const envelope = object(raw);
  const rows = platform === "meta" ? envelope.searchResults : envelope.ads;
  if (envelope.success !== true || !Array.isArray(rows)) throw new Error("Ad library returned an invalid response.");
  const unique = new Map<string, PublicAdCreative>();
  const retrieved = new Date().toISOString();
  for (const item of rows.slice(0, 500)) {
    const ad = platform === "meta" ? normalizeMeta(item, retrieved) : normalizeTikTok(item, retrieved);
    if (!ad || ad.active === false || unique.has(ad.id)) continue;
    unique.set(ad.id, {
      id: ad.id,
      platform: socialLibraries[platform],
      advertiser: ad.advertiser,
      copy: ad.copy,
      source: ad.source,
      media: adMedia(platform, object(item)),
      provenance: "live",
    });
  }
  // Lead with records whose original creative is available.
  return [...unique.values()].sort((a, b) => Number(!!b.media) - Number(!!a.media)).slice(0, 12);
}

export async function searchSocialAds(platform: RadarPlatform, query: string, country: PublicMarket, key: string) {
  const input = researchSchema.parse({ mode: "search", platform, query, country, status: "ACTIVE" });
  const url = new URL(providerRequest(input).url);
  url.searchParams.set(platform === "meta" ? "search_type" : "keyword_only", platform === "meta" ? "keyword_unordered" : "true");
  const response = await fetch(url, {
    headers: { "x-api-key": key, Accept: "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error("Ad library request failed.");
  return normalizePublicAds(platform, await readRadarJson(response, 12 * 1024 * 1024));
}

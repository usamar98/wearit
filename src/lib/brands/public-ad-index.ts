import records from "./public-ad-records.json";
import socialRecords from "./public-social-ad-records.json";
import type { PublicAdCreative } from "./public-ad-types";
import type { PublicMarket } from "./public-radar";

function words(value: string) {
  return value.toLowerCase().normalize("NFKD")
    .replace(/\p{M}/gu, "").replace(/['’]/g, "")
    .match(/[\p{L}\p{N}]+/gu) ?? [];
}

function creative(record: (typeof records)[number]): PublicAdCreative {
  return {
    id: "youtube:" + record.video,
    advertiser: record.advertiser,
    copy: record.caption,
    platform: "YouTube",
    source: "https://www.youtube.com/watch?v=" + record.video,
    media: {
      kind: "youtube",
      url: "https://www.youtube-nocookie.com/embed/" + record.video,
      poster: "https://i.ytimg.com/vi/" + record.video + "/hqdefault.jpg",
    },
    provenance: "archive",
  };
}

function indexEntry(ad: PublicAdCreative, markets: string[], tags: string) {
  return { ad, markets, tokens: words(["fashion", ad.platform, ad.advertiser, ad.copy, tags].join(" ")) };
}

const index = [
  ...records.map(record => indexEntry(creative(record), record.markets, record.tags)),
  ...socialRecords.map(record => indexEntry({
    id: "tiktok:" + record.id,
    advertiser: record.advertiser,
    copy: record.caption,
    platform: "TikTok",
    source: record.source,
    media: { kind: "video", url: record.video },
    provenance: "archive",
  }, record.markets, record.tags)),
];

export function searchPublicAdIndex(query: string, country: PublicMarket): PublicAdCreative[] {
  const terms = words(query);
  if (!terms.length) return [];
  return index
    .filter(({ markets, tokens }) =>
      (country === "ALL" || markets.includes(country)) &&
      terms.every(term => tokens.some(word => word === term || (term.length >= 3 && word.startsWith(term)))),
    )
    .map(({ ad }) => ad);
}

export function featuredPublicAds(): PublicAdCreative[] {
  return records.slice(0, 3).map(creative);
}

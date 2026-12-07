import records from "./public-ad-records.json";
import { socialCampaigns } from "./public-social-ad-records";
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
  ...socialCampaigns.map(record => indexEntry({
    id: record.id,
    advertiser: record.advertiser,
    copy: record.caption,
    platform: record.platform,
    source: record.source,
    media: record.media,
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
  return ["Meta", "TikTok", "YouTube"].flatMap(platform => {
    const entry = index.find(({ ad }) => ad.platform === platform && ad.media);
    return entry ? [entry.ad] : [];
  });
}

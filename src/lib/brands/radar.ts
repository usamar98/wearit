export const fashionCategories = [
  "Women's clothing",
  "Men's clothing",
  "Streetwear",
  "Luxury fashion",
  "Activewear",
  "Sportswear",
  "Footwear",
  "Accessories",
  "Handbags",
  "Jewelry",
  "Winter clothing",
  "Summer clothing",
  "Occasion wear",
  "Modest fashion",
  "Children's clothing",
] as const;

export const radarCountries = {
  ALL: "All supported countries",
  US: "United States",
  GB: "United Kingdom",
  PK: "Pakistan",
  CA: "Canada",
  AU: "Australia",
  NZ: "New Zealand",
  DE: "Germany",
  FR: "France",
  IT: "Italy",
  ES: "Spain",
  NL: "Netherlands",
  IE: "Ireland",
  SE: "Sweden",
  AT: "Austria",
  BE: "Belgium",
  FI: "Finland",
} as const;
export const tiktokCountries = [
  "ALL",
  "DE",
  "FR",
  "IT",
  "ES",
  "NL",
  "IE",
  "SE",
  "AT",
  "BE",
  "FI",
];
export type RadarPlatform = "meta" | "tiktok";
export type RadarAd = {
  platform: RadarPlatform;
  id: string;
  advertiser: string | null;
  advertiserId: string | null;
  copy: string | null;
  format: string | null;
  cta: string | null;
  start: string | null;
  end: string | null;
  active: boolean | null;
  source: string;
  landing: string | null;
  placements: string[];
  retrieved: string;
  offer: string | null;
};
export type RadarCompany = {
  id: string;
  name: string;
  category: string | null;
  verification: string | null;
};
export type RadarAnalysis = {
  kind: "worksheet" | "ai";
  fields: Record<string, string | null>;
  direction: string;
  experiments: string[];
};
export type RadarReference = {
  id: string;
  ad: RadarAd;
  saved: boolean;
  collection: string;
  notes: string;
  analysis: RadarAnalysis | null;
  created_at: string;
};
export type RadarWatch = {
  id: string;
  name: string;
  advertiser_id: string;
  website: string | null;
  country: string;
  category: string;
  platform: "meta";
};
export type RadarSnapshot = {
  id: string;
  competitor_id: string;
  retrieved_at: string;
  ads: RadarAd[];
  new_ids: string[];
  returning_ids: string[];
  offers: string[];
  new_offers: string[];
  baseline: boolean;
};
export type RadarObservation = {
  retrieved_at: string;
  active: boolean | null;
  format: string | null;
};
export type RadarPage = {
  refs: RadarReference[];
  companies: RadarCompany[];
  next: string | null;
  cached: boolean;
  hit: string;
};
export type RadarDashboard = {
  live: boolean;
  ai: boolean;
  tiktok: boolean;
  refs: RadarReference[];
  watches: RadarWatch[];
  snapshots: RadarSnapshot[];
  history: RadarObservation[];
  nextBefore: string | null;
};

type Row = Record<string, unknown>;
export function object(value: unknown): Row {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
}
function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function label(value: unknown, max = 160): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value
    .trim()
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  return cleaned && !cleaned.includes("{{") ? cleaned.slice(0, max) : null;
}
export function externalId(value: unknown): string | null {
  if (typeof value === "number" && !Number.isSafeInteger(value)) return null;
  return (typeof value === "string" || typeof value === "number") &&
    /^\d{1,32}$/.test(String(value))
    ? String(value)
    : null;
}
export function safeRadarUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !url.hostname.includes(".") ||
      /^(\d+[.]|\[)|(?:[.]localhost|[.]local|[.]internal|[.]test|[.]invalid|[.]example|[.]lan|[.])$/i.test(
        url.hostname,
      ) ||
      /(?:^|[.])(?:fbcdn\.net|tiktokcdn\.com|cdninstagram\.com)$/.test(
        url.hostname,
      ) ||
      /\.(?:mp4|webm|jpe?g|png|webp|gif|zip|exe|pdf)(?:$|\/)/i.test(
        url.pathname,
      )
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
function date(value: unknown, unit: "s" | "ms") {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0)
    return null;
  const d = new Date(value * (unit === "s" ? 1000 : 1));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
function observedOffer(copy: string | null) {
  if (!copy) return null;
  const discount = copy.match(
    /\b(?:(?:up to|at least|extra|additional)\s+)?\d{1,3}(?:\.\d+)?\s*(?:%|percent)\s+off\b/i,
  );
  if (discount) return "Source mentions “" + discount[0].toLowerCase() + "”";
  if (/\bfree shipping\b/i.test(copy)) return "Free shipping mentioned";
  if (/\b(?:discount|sale|percent off)\b|\d%\s*off\b/i.test(copy))
    return "Discount mentioned";
  if (/\b(?:pre-order|preorder|pre order)\b/i.test(copy))
    return "Preorder mentioned";
  return null;
}
export function normalizeMeta(
  input: unknown,
  retrieved: string,
): RadarAd | null {
  const a = object(input),
    s = object(a.snapshot);
  const id = externalId(a.ad_archive_id ?? a.adArchiveID);
  if (!id) return null;
  const card = object(list(s.cards)[0]);
  const copy =
    label(object(s.body).text ?? s.body, 650) ??
    label(card.body, 650) ??
    label(s.title ?? card.title, 650);
  const active = a.is_active ?? a.isActive;
  return {
    id,
    platform: "meta",
    advertiser: label(a.page_name ?? a.pageName ?? s.page_name),
    advertiserId: externalId(a.page_id ?? a.pageID),
    copy,
    format: label(s.display_format),
    cta: label(s.cta_text ?? card.cta_text),
    start: date(a.start_date ?? a.startDate, "s"),
    end: date(a.end_date ?? a.endDate, "s"),
    active: typeof active === "boolean" ? active : null,
    source: "https://www.facebook.com/ads/library/?id=" + id,
    landing: safeRadarUrl(s.link_url) ?? safeRadarUrl(card.link_url),
    placements: list(a.publisher_platform ?? a.publisherPlatform)
      .map((v) => label(v))
      .filter((v): v is string => !!v)
      .slice(0, 8),
    retrieved,
    offer: observedOffer(copy),
  };
}
export function normalizeTikTok(
  input: unknown,
  retrieved: string,
): RadarAd | null {
  const a = object(input),
    id = externalId(a.id);
  if (!id) return null;
  const copy = label(a.ad_title, 650);
  return {
    id,
    platform: "tiktok",
    advertiser: label(a.name ?? a.brand_name),
    advertiserId: externalId(a.adv_biz_ids),
    copy,
    format:
      list(a.videos).length || object(a.video_info).video_url
        ? "VIDEO"
        : list(a.image_urls).length
          ? "IMAGE"
          : null,
    cta: null,
    start: date(a.first_shown_date, "ms"),
    end: date(a.last_shown_date, "ms"),
    active: null,
    source:
      typeof a.creative_center_url === "string" &&
      a.creative_center_url.startsWith(
        "https://ads.tiktok.com/business/creativecenter/topads/" + id + "/",
      )
        ? "https://ads.tiktok.com/business/creativecenter/topads/" +
          id +
          "/pc/en"
        : "https://library.tiktok.com/ads/detail/?ad_id=" + id,
    landing: null,
    placements: [],
    retrieved,
    offer: observedOffer(copy),
  };
}
export function normalizeCompanies(value: unknown): RadarCompany[] {
  return list(value)
    .slice(0, 100)
    .flatMap((v) => {
      const row = object(v),
        id = externalId(row.page_id),
        name = label(row.name);
      return id && name && !row.page_is_deleted
        ? [
            {
              id,
              name,
              category: label(row.category),
              verification: label(row.verification),
            },
          ]
        : [];
    });
}
export function originalRadarBrief(
  ad: RadarAd,
  analysis?: RadarAnalysis | null,
) {
  const format = ad.format?.toUpperCase() || "";
  const video = /VIDEO|REEL/.test(format);
  const series = /CAROUSEL|MULTI[_ -]?IMAGE/.test(format);
  const hook = analysis?.fields["Marketing hook"] || openingSignal(ad);
  const shot = series
    ? "Build three cards for your own garment. Show the complete silhouette, isolate a construction detail, then return to the complete look with your call to action."
    : video
      ? "Film your own garment in three beats. Open on the full silhouette, move into a visible construction detail, then hold a clean closing frame for the call to action."
      : "Photograph your own garment for a feed ad. Keep the silhouette readable at thumbnail size and leave space beside it for a short headline.";
  const hookDirections: Record<string, string> = {
    "Occasion styling": "Show how the piece fits one occasion your shoppers actually dress for.",
    "Product benefit": "Demonstrate one visible benefit from your own product brief.",
    "Offer-led opening": "Use only an offer confirmed in your campaign brief and make its terms readable.",
    "Question": "Write an original styling question and answer it with the garment in the next frame.",
    "New collection": "Introduce the specific piece by name, then show the detail that distinguishes it in your collection.",
    "Product detail": "Use a close crop of a verifiable material, seam or fastening from your own product photo.",
  };
  const direction = [shot, hook && hookDirections[hook]].filter(Boolean).join(" ");
  const experiments = [
    video ? "Test a full look against a fabric detail in the opening two seconds. Keep spend fixed and compare early video retention."
      : series ? "Test a complete look against a detail crop on the cover card. Keep the other cards fixed and compare outbound clicks per impression."
      : "Test a full silhouette against a close crop of the same photograph. Compare outbound clicks per impression at equal spend.",
    ad.offer
      ? "Compare your verified offer headline with a product-detail headline. Measure product-page visits with the same image and audience."
      : "Test a styling question against the product name as the headline. Compare product-page visits with the same photograph and audience.",
  ];
  return { direction, experiments };
}
function openingSignal(ad: RadarAd) {
  const opening = ad.copy?.trim().split(/(?<=[.!?])\s|\n/, 1)[0]?.slice(0, 140);
  if (!opening) return null;
  if (opening.includes("?")) return "Question";
  if (observedOffer(opening)) return "Offer-led opening";
  if (/\b(new collection|new arrivals?|just dropped)\b/i.test(opening)) return "New collection";
  if (/\b(wedding|party|black tie|occasion)\b/i.test(opening)) return "Occasion styling";
  if (/\b(pleat(?:ed|s)?|stitch(?:ing)?|ribbed|embroidere?d|linen|cotton|merino|cashmere)\b/i.test(opening)) return "Product detail";
  return null;
}
export function worksheet(ad: RadarAd): RadarAnalysis {
  return {
    kind: "worksheet",
    ...originalRadarBrief(ad),
    fields: {
      "Marketing hook": openingSignal(ad),
      "Creative format": ad.format,
      "Offer strategy": ad.offer,
      "Call to action": ad.cta,
      "Product category": null,
      "Product positioning": null,
      "Emotional appeal": null,
      "Audience hypothesis": null,
      "Possible pain point": null,
      "Visual composition": null,
      "Photography style": null,
    },
  };
}

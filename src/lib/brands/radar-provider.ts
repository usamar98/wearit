import { z } from "zod";
import {
  externalId,
  fashionCategories,
  normalizeCompanies,
  normalizeMeta,
  normalizeTikTok,
  object,
  radarCountries,
  tiktokCountries,
} from "./radar";
import type { RadarAd, RadarCompany } from "./radar";

export const researchSchema = z
  .object({
    mode: z.enum([
      "search",
      "advertisers",
      "advertiserAds",
      "detail",
      "refresh",
    ]),
    platform: z.enum(["meta", "tiktok"]).default("meta"),
    query: z.string().trim().max(120).default(""),
    category: z.enum(fashionCategories).optional(),
    country: z
      .enum(
        Object.keys(radarCountries) as [
          keyof typeof radarCountries,
          ...(keyof typeof radarCountries)[],
        ],
      )
      .default("ALL"),
    status: z.enum(["ALL", "ACTIVE", "INACTIVE"]).default("ALL"),
    media: z.enum(["ALL", "VIDEO", "IMAGE"]).default("ALL"),
    start: z.iso.date().optional(),
    end: z.iso.date().optional(),
    language: z
      .string()
      .regex(/^[A-Z]{2}$/)
      .optional(),
    id: z
      .string()
      .regex(/^\d{1,32}$/)
      .optional(),
    proof: z.uuid().optional(),
    watchId: z.uuid().optional(),
    previous: z.uuid().optional(),
  })
  .superRefine((v, c) => {
    function issue(message: string) {
      c.addIssue({ code: "custom", message });
    }
    if (v.mode === "search" && !(v.query || v.category))
      issue("Enter a keyword or select a fashion category.");
    if (v.mode === "advertisers" && !v.query)
      issue("Enter an advertiser name.");
    if (v.mode === "advertiserAds" && !(v.id && v.proof))
      issue("Select a resolved advertiser.");
    if (v.mode === "detail" && !v.id) issue("An observed ad ID is required.");
    if (v.mode === "refresh" && !v.watchId) issue("Select a watchlist entry.");
    if (v.start && v.end && v.start > v.end)
      issue("The end date must follow the start date.");
    if (v.platform === "tiktok") {
      if (!["search", "detail"].includes(v.mode))
        issue("Advertiser watchlists use Meta page IDs.");
      if (!tiktokCountries.includes(v.country) || v.language)
        issue("This TikTok filter is unavailable.");
      if (!!v.start !== !!v.end)
        issue("TikTok date searches require both dates.");
    }
  });
export type ResearchInput = z.infer<typeof researchSchema>;
export type ProviderPage = {
  ads: RadarAd[];
  companies: RadarCompany[];
  cursor: string | null;
  retrieved: string;
};
export function providerRequest(input: ResearchInput, cursor?: string | null) {
  const { platform, mode } = input;
  const params = new URLSearchParams();
  let path: string;
  if (mode === "detail") {
    path =
      platform === "meta"
        ? "/v1/facebook/adLibrary/ad"
        : "/v1/tiktok/ad-library/ad";
    params.set(platform === "meta" ? "id" : "ad_id", input.id!);
  } else if (mode === "advertisers") {
    path = "/v1/facebook/adLibrary/search/companies";
    params.set("query", input.query);
  } else {
    const query = [input.query, input.category].filter(Boolean).join(" ");
    if (platform === "meta") {
      path =
        mode === "search"
          ? "/v1/facebook/adLibrary/search/ads"
          : "/v1/facebook/adLibrary/company/ads";
      params.set(
        mode === "search" ? "query" : "pageId",
        mode === "search" ? query : input.id!,
      );
      params.set("country", input.country);
      params.set("status", input.status);
      params.set("media_type", input.media);
      if (input.start) params.set("start_date", input.start);
      if (input.end) params.set("end_date", input.end);
      if (input.language) params.set("language", input.language);
    } else {
      path = "/v1/tiktok/ad-library/search";
      params.set("query", query);
      params.set("region", input.country.toLowerCase());
      params.set("ad_status", input.status.toLowerCase());
      params.set("ad_type", input.media.toLowerCase());
      params.set("sort", "last_shown_date,desc");
      if (input.start && input.end) {
        params.set("start_time", String(Date.parse(input.start) / 1000));
        params.set("end_time", String(Date.parse(input.end) / 1000 + 86399));
      }
    }
    if (cursor) params.set("cursor", cursor);
  }
  const post =
    platform === "meta" && !!cursor && params.toString().length > 3500;
  const base = "https://api.scrapecreators.com" + path;
  return {
    url: post ? base : base + "?" + params.toString(),
    method: post ? "POST" : "GET",
    body: post ? JSON.stringify(Object.fromEntries(params)) : undefined,
  };
}
export function normalizeResponse(
  input: ResearchInput,
  body: unknown,
  retrieved: string,
): ProviderPage {
  const r = object(body);
  if (r.success !== true)
    throw new Error("Unexpected response from the ad library.");
  const companiesOnly = input.mode === "advertisers";
  const rows = companiesOnly
    ? r.searchResults
    : input.mode === "detail"
      ? [r]
      : input.platform === "tiktok"
        ? r.ads
        : input.mode === "search"
          ? r.searchResults
          : r.results;
  if (!Array.isArray(rows))
    throw new Error("The provider changed its result format.");
  const parsed = companiesOnly
    ? []
    : rows.map((row) =>
        input.platform === "meta"
          ? normalizeMeta(row, retrieved)
          : normalizeTikTok(row, retrieved),
      );
  if (parsed.some((row) => !row))
    throw new Error("The provider returned an unusable ad identifier.");
  const ads = [
    ...new Map(
      parsed.filter((v): v is RadarAd => !!v).map((ad) => [ad.id, ad]),
    ).values(),
  ];
  if (input.mode === "detail" && externalId(ads[0]?.id) !== input.id)
    throw new Error("The detail response did not match this ad.");
  const matching = ["advertiserAds", "refresh"].includes(input.mode)
    ? ads.filter((a) => a.advertiserId === input.id)
    : ads;
  if (matching.length !== ads.length)
    throw new Error("The advertiser ID changed in the source response.");
  if (ads.length > 500)
    throw new Error("The source page exceeds WearBrief's storage limit.");
  const cursor =
    input.mode !== "detail" &&
    !companiesOnly &&
    r.has_more !== false &&
    typeof r.cursor === "string" &&
    r.cursor.length
      ? r.cursor
      : null;
  if (cursor && cursor.length > 64000)
    throw new Error("The provider returned an oversized cursor.");
  return {
    ads: matching,
    companies: companiesOnly ? normalizeCompanies(rows) : [],
    cursor,
    retrieved,
  };
}

export async function readRadarJson(
  response: Response | Request,
  maxBytes: number,
): Promise<unknown> {
  const stream = response.body?.getReader();
  if (!stream) throw new Error("Missing body.");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await stream.read();
      if (done) break;
      bytes += value.length;
      if (bytes > maxBytes) {
        await stream.cancel();
        throw new Error("Body is too large.");
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    stream.releaseLock();
  }
}

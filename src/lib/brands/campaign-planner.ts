import { z } from "zod";
import {
  defaultBrief,
  objectives,
  platforms,
  type Brief,
  type Kit,
} from "./content";
import type { StudioQuote } from "./fal-contract";

export const quantityLabels = {
  photos: "Product photographs",
  ads: "Static ad variations",
  carousels: "Carousels",
  videos: "15-second runway ads",
  headlines: "Headlines",
  captions: "Captions",
};
const quantity = z.number().int().min(0).max(12);
export const packageSchema = z
  .object({
    photos: quantity,
    ads: quantity,
    carousels: quantity,
    videos: quantity,
    headlines: quantity,
    captions: quantity,
  })
  .refine(
    (value) => Object.values(value).some(Boolean),
    "Choose at least one deliverable.",
  );
export type PackageCounts = z.infer<typeof packageSchema>;
export const defaultPackage: PackageCounts = {
  photos: 4,
  ads: 3,
  carousels: 1,
  videos: 1,
  headlines: 3,
  captions: 3,
};
const short = z.string().trim().max(160);
export const rankingWeights = z.object({
  demand: z.number().int().min(0).max(100),
  growth: z.number().int().min(0).max(100),
  season: z.number().int().min(0).max(100),
  relevance: z.number().int().min(0).max(100),
  intent: z.number().int().min(0).max(100),
});
export const defaultRankingWeights = {
  demand: 25,
  growth: 20,
  season: 15,
  relevance: 25,
  intent: 15,
};
export function parseScoreWeights(value: string) {
  const values = value.split(",").map(Number);
  if (values.length !== 5) return defaultRankingWeights;
  const result = rankingWeights.safeParse({
    demand: values[0],
    growth: values[1],
    season: values[2],
    relevance: values[3],
    intent: values[4],
  });
  return result.success ? result.data : defaultRankingWeights;
}
const paragraph = z.string().trim().min(1).max(1000);
export const plannerInputs = z.object({
  product: z.uuid(),
  name: short.min(1).max(140),
  country: short.min(1),
  language: short.min(1),
  objective: z.enum(objectives),
  platforms: z.array(z.enum(platforms)).min(1).max(platforms.length),
  audience: z.string().trim().max(800),
  offer: short,
  budget: short,
  style: short,
  research: z.uuid().nullable(),
  keyword: z.string().trim().max(200),
  reference: z.uuid().nullable(),
  season: z.enum(["", "winter", "spring", "summer", "autumn"]).default(""),
  occasion: short.default(""),
  category: short.default(""),
  relatedCategories: z.string().trim().max(200).default(""),
  weights: rankingWeights.default(defaultRankingWeights),
});
export type PlannerInputs = z.infer<typeof plannerInputs>;
const lines = z.array(paragraph).min(1).max(8);
export const creativeSchema = z.object({
  concept: paragraph,
  positioning: paragraph,
  direction: paragraph,
  hooks: z.array(short.min(1)).min(3).max(5),
  photography: lines,
  video: lines,
  cta: short.min(1),
  formats: lines,
  experiments: z.array(short.min(1)).min(1).max(8),
  headlines: z.array(short.min(1)).max(12),
  captions: z.array(paragraph).max(12),
});
export type Creative = z.infer<typeof creativeSchema>;
export type PlannerProduct = {
  id: string;
  name: string;
  category: string;
  colors: string;
  materials: string;
  asset_id: string | null;
};
export type Evidence = {
  demand: {
    id: string;
    source: string;
    keyword: string;
    country: string;
    language: string;
    observedAt: string;
    updatedAt: string | null;
    volume: number | null;
    difficulty: number | null;
    intent: string | null;
    related?: { keyword: string; volume: number | null }[];
    growth?: { percent: number; from: string; through: string } | null;
    opportunity?: {
      score: number | null;
      factors: { key: string; value: number | null; weight: number }[];
    };
  } | null;
  ad: {
    id: string;
    platform: string;
    advertiser: string | null;
    format: string | null;
    observedAt: string;
    start: string | null;
    source: string;
    interpretation: string;
    experiments: string[];
  } | null;
};
export type StoredPlan = {
  version: 1;
  inputs: PlannerInputs;
  creative: Creative;
  quantities: PackageCounts;
  evidence: Evidence;
  brand: string;
  approvedAt: string;
  estimatedCredits: number | null;
};
export type PlanQuote = Pick<
  StudioQuote,
  "key" | "label" | "credits" | "enabled" | "reason"
>;
export function estimatePackage(
  quantities: PackageCounts,
  quotes: PlanQuote[],
  complimentary: boolean,
) {
  const lines = (
    [
      ["photos", "standard"],
      ["videos", "video-fashion-film"],
    ] as const
  )
    .filter(([field]) => quantities[field] > 0)
    .map(([field, key]) => ({
      count: quantities[field],
      quote: quotes.find((q) => q.key === key),
    }));
  return {
    lines,
    total: complimentary
      ? 0
      : lines.some((line) => line.quote?.credits == null)
        ? null
        : lines.reduce(
            (sum, line) => sum + line.count * line.quote!.credits!,
            0,
          ),
  };
}

export function draftCreative(
  inputs: PlannerInputs,
  product: PlannerProduct,
  kit: Kit,
  evidence: Evidence,
  counts: PackageCounts,
): Creative {
  const garment = product.name;
  const brand = kit.name || "the collection";
  const detail = [product.colors, product.materials]
    .filter(Boolean)
    .join(" · ");
  const hooks = [
    `Meet ${garment}.`,
    `How would you style ${garment}?`,
    `A closer look at ${garment}.`,
  ].map((t) => t.slice(0, 160));
  const cta = kit.cta || "Explore the collection";
  const takes = [
    "The full look",
    "A closer look",
    "The styling edit",
    "From another angle",
    "In focus",
    "The outfit edit",
    "From head to toe",
    "The opening look",
    "The finishing detail",
    "On the rail",
    "On model",
    "The collection edit",
  ];
  return {
    concept: `Introduce ${garment} for ${inputs.objective.toLowerCase()} in ${inputs.country}${inputs.season ? " during " + inputs.season : ""}.${inputs.occasion ? " Plan the release around " + inputs.occasion + "." : ""} Follow the product from a clean silhouette to one detail visible in the source photograph.`,
    positioning: [
      kit.positioning || `Present ${garment} as part of ${brand}.`,
      detail && `Product details supplied by the brand: ${detail}.`,
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 1000),
    direction: [
      inputs.style ||
        kit.photography ||
        "Use consistent light and keep the full garment visible.",
      evidence.ad?.interpretation,
      evidence.demand &&
        `Test whether a product detail relevant to “${evidence.demand.keyword}” helps explain this garment.`,
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 1000),
    hooks,
    photography: [
      `Shoot a straight-on, full-length view of ${garment}.`,
      "Crop the verified product detail with soft directional light.",
      "Photograph the same garment in an original styled look.",
    ],
    video: [
      `Start with an approved full-length photo of a model wearing ${garment}. Follow the model walking toward camera, cut to the garment moving in profile, then finish on a held pose with room for “${cta}”.`,
    ],
    cta,
    formats: inputs.platforms.map((platform) =>
      platform === "TikTok"
        ? "TikTok · vertical 9:16 video"
        : platform === "Pinterest"
          ? "Pinterest · 2:3 pin"
          : `${platform} · portrait feed artwork`,
    ),
    experiments: evidence.ad?.experiments.slice(0, 4) || [
      "Compare full-look and detail-first openings with the same audience and budget.",
      "Test a styling question against the product name. Compare product-page visits.",
    ],
    headlines: takes
      .slice(0, counts.headlines)
      .map((t) => `${garment} · ${t}`.slice(0, 160)),
    captions: takes
      .slice(0, counts.captions)
      .map((t, i) =>
        [
          `${t} with ${garment}.`,
          i % 2 && detail ? detail + "." : "",
          inputs.offer,
          cta,
        ]
          .filter(Boolean)
          .join(" "),
      ),
  };
}
export function campaignBrief(
  inputs: PlannerInputs,
  creative: Creative,
  kit: Kit,
  counts: PackageCounts,
): Brief {
  const outputs: Brief["outputs"] = [];
  if (counts.photos) outputs.push("Product photography");
  if (counts.ads) outputs.push("Static ad");
  if (counts.carousels) outputs.push("Carousel");
  if (counts.videos) outputs.push("Video");
  if (counts.headlines || counts.captions) outputs.push("Advertising copy");
  return {
    ...defaultBrief,
    objective: inputs.objective,
    platform: inputs.platforms[0],
    country: inputs.country,
    language: inputs.language,
    audience: inputs.audience,
    offer: inputs.offer,
    style: inputs.style,
    voice: kit.voice,
    cta: creative.cta,
    direction: creative.direction,
    experiments: creative.experiments,
    outputs,
    verified: true,
  };
}

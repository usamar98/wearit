import { z } from "zod";

export const photoStyles = [
  "Catalog",
  "Studio",
  "Lifestyle",
  "On-model",
  "Luxury editorial",
  "Streetwear",
  "Product close-up",
  "Seasonal",
  "Website hero",
  "Collection",
] as const;
export const backdrops = [
  "Warm ivory seamless",
  "Cool grey studio",
  "City street",
  "Natural landscape",
  "Indoor daylight",
] as const;
export const lights = [
  "Soft daylight",
  "Window light",
  "Hard directional",
  "Golden hour",
  "Studio softbox",
] as const;
export const compositions = [
  "Full garment",
  "Full-length portrait",
  "Waist-up",
  "Detail crop",
  "Flat lay",
] as const;
export const ratios = ["1:1", "4:5", "9:16", "16:9"] as const;
export const motions = [
  "Slow camera push-in",
  "Gentle side pan",
  "Product detail reveal",
  "Fashion editorial movement",
] as const;
export const modelKeys = [
  "standard",
  "advanced",
  "tryon",
  "garment-transfer",
  "video-standard",
  "video-pro",
  "concept",
] as const;
export type ModelKey = (typeof modelKeys)[number];
export type StudioMode = "photography" | "video";
export const batchSchema = z
  .object({
    id: z.uuid(),
    productIds: z
      .array(z.uuid())
      .min(2)
      .max(3)
      .refine((ids) => new Set(ids).size === ids.length),
  })
  .strict();
export type StudioBatch = z.infer<typeof batchSchema>;
export const profileSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    style: z.enum(photoStyles),
    background: z.enum(backdrops),
    lighting: z.enum(lights),
    composition: z.enum(compositions),
    ratio: z.enum(ratios),
  })
  .strict();
export type ModelProfile = z.infer<typeof profileSchema>;

export const generationRequest = z
  .object({
    workspaceId: z.uuid(),
    requestKey: z.uuid(),
    productId: z.uuid(),
    campaignId: z.uuid().optional(),
    batch: batchSchema.optional(),
    model: z.enum(modelKeys),
    modelAssetId: z.uuid().optional(),
    sourceAssetId: z.uuid().optional(),
    style: z.enum(photoStyles).default("Catalog"),
    background: z.enum(backdrops).default("Warm ivory seamless"),
    lighting: z.enum(lights).default("Soft daylight"),
    composition: z.enum(compositions).default("Full garment"),
    ratio: z.enum(ratios).default("4:5"),
    motion: z.enum(motions).default("Slow camera push-in"),
    talent: z
      .enum(["Garment only", "Synthetic adult model", "My reference model"])
      .default("Garment only"),
    quantity: z.literal(1).default(1),
    rightsConfirmed: z.literal(true),
    confirmCredits: z.int().positive(),
    confirmUsd: z.number().positive(),
    confirmPremium: z.boolean().default(false),
    confirmVideo: z.boolean().default(false),
    confirmBatch: z.boolean().default(false),
  })
  .strict();
export type GenerationInput = z.infer<typeof generationRequest>;
export type StudioQuote = {
  key: ModelKey;
  label: string;
  mode: StudioMode;
  estimatedUsd: number;
  credits: number | null;
  enabled: boolean;
  reason: string | null;
  premium: boolean;
  requiresModel: boolean;
  minimumPlan: "starter" | "pro";
  maxOutputs: number;
};
export type PublicJob = {
  productId?: string;
  campaignId?: string;
  approved?: boolean;
  review?: GarmentReview | null;
  id: string;
  state: string;
  title: string;
  model: string;
  sourceId: string | null;
  assetId: string | null;
  video: boolean;
  createdAt: string;
  statusDetail: string | null;
};

export const reviewCategories = [
  "Color",
  "Pattern or logo",
  "Fabric or texture",
  "Buttons, seams or zippers",
  "Shape or fit",
  "Other",
] as const;
export type GarmentReview = {
  id: string;
  status: "open" | "resolved";
  category: (typeof reviewCategories)[number];
  note: string;
  reportedAt: string;
};
export const outputReviewCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }).strict(),
  z.object({ action: z.literal("resolve"), reviewId: z.uuid() }).strict(),
  z
    .object({
      action: z.literal("flag"),
      category: z.enum(reviewCategories),
      note: z.string().trim().max(500).default(""),
    })
    .strict(),
]);

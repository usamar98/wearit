import { bananaKeys, bananaResolution, isSpeechEngine, secondRange, speechEngines, timedVideo } from "./studio-engines";
import { z } from "zod";
import { directorBriefSchema, directorVideoModel, type DirectorBrief } from "./fashion-director";
import { motionNames } from "./motion-presets";
import { fashionFilmDirections, fashionFilmInputError, fashionFilmScriptMaxLength, type FashionFilmDirection } from "./fashion-film";
import { miniMaxMinSeconds, miniMaxMaxSeconds, miniMaxPromptMaxLength } from "./minimax-ad";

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
  "Evening interior with warm, defocused lights",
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
export const motions = motionNames;
export const fashionFilmModels = ["video-fashion-film", "video-fashion-film-audio"] as const;
export function isFashionFilmModel(key: string): key is (typeof fashionFilmModels)[number] {
  return key === "video-fashion-film" || key === "video-fashion-film-audio";
}
export const advancedModelKeys = [
  "talking-ad", "brand-model", "outfit", "reframe", "motion-transfer", "video-upscale",
  "background-remove", "image-upscale",
] as const;
export type AdvancedModelKey = (typeof advancedModelKeys)[number];
export type ImageUtility = "background-remove" | "image-upscale";
export function isImageUtility(model: string): model is ImageUtility {
  return model === "background-remove" || model === "image-upscale";
}
export function supportsPhotoReference(model: string) {
  return !!bananaResolution(model) || model === "standard" || model === "advanced" || model === "editorial";
}
export function isAdvancedModel(key: string | undefined): key is AdvancedModelKey {
  return advancedModelKeys.some((model) => model === key);
}
export const modelAges = ["18–25", "26–40", "41–60", "61+"] as const;
export const modelBodyTypes = ["Slender", "Average", "Athletic", "Plus-size"] as const;
export const reframeRatios = ["1:1", "9:16", "16:9"] as const;
export const modelTraitsSchema = z.object({
  name: z.string().trim().min(1).max(80),
  appearance: z.string().trim().min(1).max(120),
  age: z.enum(modelAges),
  bodyType: z.enum(modelBodyTypes),
  hair: z.string().trim().min(1).max(120),
}).strict();
export const modelKeys = [
  "standard",
  "advanced",
  "editorial",
  "tryon",
  "garment-transfer",
  "video-standard",
  "video-pro",
  "video-cinema",
  "video-minimax",
  ...fashionFilmModels,
  "concept",
  ...advancedModelKeys,
  ...bananaKeys, ...speechEngines, "video-muse","video-kling45","video-draft","video-finish","video-motion",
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
    productId: z.uuid().optional(),
    campaignId: z.uuid().optional(),
    director: directorBriefSchema.optional(),
    batch: batchSchema.optional(),
    model: z.enum(modelKeys),
    modelAssetId: z.uuid().optional(),
    sourceAssetId: z.uuid().optional(),
    endAssetId: z.uuid().optional(),
    script: z.string().trim().min(1).max(200)
      .regex(/[\p{L}\p{N}]/u, "Enter a spoken line.")
      .refine((value) => value.split(/\s+/u).length <= 24, "Use up to 24 spoken words for a ten-second ad.")
      .optional(),
    modelTraits: modelTraitsSchema.optional(),
    outfitProductIds: z.array(z.uuid()).min(1).max(3).optional(),
    draftAssetId: z.uuid().optional(),
    motionAssetId: z.uuid().optional(),
    style: z.enum(photoStyles).default("Catalog"),
    background: z.enum(backdrops).default("Warm ivory seamless"),
    lighting: z.enum(lights).default("Soft daylight"),
    composition: z.enum(compositions).default("Full garment"),
    ratio: z.enum(ratios).default("4:5"),
    motion: z.enum(motions).default("Slow camera push-in"),
    motionPrompt: z.string().trim().min(1).max(400).optional(),
    photoPrompt: z.string().trim().min(1).max(400).optional(),
    durationSeconds: z.int().min(3).max(45).optional(),
    adPrompt: z.string().trim().min(1).max(miniMaxPromptMaxLength).optional(),
    filmDirection: z.enum(fashionFilmDirections).optional(),
    filmScript: z.string().trim().min(1).max(fashionFilmScriptMaxLength).transform(value => value.replace(/\s+/gu, " ")).optional(),
    talent: z
      .enum(["Garment only", "Synthetic adult model", "My reference model"])
      .default("Garment only"),
    quantity: z.literal(1).default(1),
    rightsConfirmed: z.literal(true),
    creatorConsent: z.literal(true).optional(),
    confirmCredits: z.int().positive(),
    confirmUsd: z.number().positive(),
    confirmPremium: z.boolean().default(false),
    confirmVideo: z.boolean().default(false),
    confirmBatch: z.boolean().default(false),
  })
  .strict()
  .superRefine((input, ctx) => {
    const issue = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    if (input.director) {
      const preview = supportsPhotoReference(input.model);
      const finish = input.model === "video-finish" && input.director.engine === "video-draft";
      if (
        !input.campaignId ||
        input.batch ||
        input.modelAssetId ||
        input.endAssetId ||
        input.photoPrompt ||
        input.ratio !== input.director.ratio ||
        (preview
          ? !!input.sourceAssetId
          : !input.sourceAssetId || (!finish && input.model !== directorVideoModel(input.director))) ||
        (!preview && input.motionAssetId !== input.director.motionAssetId) ||
        ((input.model === "video-minimax" || timedVideo(input.model)) &&
          input.durationSeconds !== input.director.seconds)
      )
        issue("director", "Choose a campaign, matching preview and supported video length.");
    }
    if (input.photoPrompt && !supportsPhotoReference(input.model))
      issue("photoPrompt", "Photo direction requires an image edit.");
    if ((input.model === "video-finish") !== !!input.draftAssetId)
      issue("draftAssetId", "Select the approved draft for finishing.");
    if (["video-draft", "video-finish", "video-motion"].includes(input.model) && !input.director)
      issue("director", "Open Fashion Director to review this shot.");
    if (isSpeechEngine(input.model) || timedVideo(input.model)) {
      if (!input.campaignId || !input.sourceAssetId || input.batch || input.modelAssetId || input.adPrompt)
        issue("model", "Select one approved campaign still.");
      if (timedVideo(input.model)) {
        const [min, max] = secondRange(input.model);
        if (!input.durationSeconds || input.durationSeconds < min || input.durationSeconds > max)
          issue("durationSeconds", "Choose a supported duration.");
      } else if (
        input.durationSeconds !== undefined ||
        (input.model === "ugc-voice" && (input.script?.split(/\s+/).length ?? 0) > 18)
      )
        issue("script", "Use up to 18 words for a short voiceover.");
    } else if (input.model === "video-minimax") {
      if (
        !input.durationSeconds ||
        input.durationSeconds < miniMaxMinSeconds ||
        input.durationSeconds > miniMaxMaxSeconds
      )
        issue("durationSeconds", "Choose an ad length from 5 to 30 seconds.");
      if (!input.adPrompt) issue("adPrompt", "Describe the ad you want to create.");
      if (!input.sourceAssetId) issue("sourceAssetId", "Choose an approved product photograph.");
      if (input.batch) issue("batch", "Submit one ad at a time.");
      if (input.modelAssetId) issue("modelAssetId", "The ad uses the subject in the starting photograph.");
    } else if (input.durationSeconds !== undefined || input.adPrompt !== undefined) {
      issue("model", "Choose MiniMax to set a custom ad prompt and duration.");
    }
    if (isFashionFilmModel(input.model)) {
      const error = fashionFilmInputError(input.filmDirection, input.filmScript);
      if (error) issue(input.filmDirection ? "filmScript" : "filmDirection", error);
      if ((input.model === "video-fashion-film-audio") !== (input.filmDirection === "product-intro"))
        issue("model", "Choose the spoken film price for a product introduction.");
      if (!input.sourceAssetId) issue("sourceAssetId", "Choose an approved on-model photograph.");
      if (input.batch) issue("batch", "Submit one film at a time.");
    } else if (input.filmDirection !== undefined || input.filmScript !== undefined) {
      issue("filmDirection", "Choose a fashion film to use this direction.");
    }
    if (input.motionPrompt && !["video-standard", "video-pro", "video-cinema","video-muse","video-kling45"].includes(input.model))
      issue("motionPrompt", "Motion direction requires an image-to-video model.");
    if (input.endAssetId && (input.model !== "video-pro" || input.endAssetId === input.sourceAssetId))
      issue("endAssetId", "Choose a different approved end frame with Kling 2.5 Pro.");
    if (input.model === "brand-model") {
      if (input.productId || input.campaignId) issue("productId", "Create the model in the workspace's cast.");
    } else if (!input.productId) issue("productId", "Choose a workspace product.");

    const advancedFields = [
      ["talking-ad", "script"], ["brand-model", "modelTraits"],
      ["outfit", "outfitProductIds"], ["motion-transfer", "motionAssetId"],
    ] as const;
    for (const [model, key] of advancedFields) {
      const uses =
        input.model === model ||
        (key === "script" && isSpeechEngine(input.model)) ||
        (key === "motionAssetId" && input.model === "video-motion");
      if (uses !== (input[key] !== undefined))
        issue(key, `${key} is required and can only be used with ${model}.`);
    }
    if (!isAdvancedModel(input.model)) return;
    if (input.batch) issue("batch", "Submit one creative at a time.");
    if (input.outfitProductIds) {
      const ids = [input.productId, ...input.outfitProductIds];
      if (new Set(ids).size !== ids.length) issue("outfitProductIds", "Choose different garments.");
    }
    if (input.modelAssetId && input.model !== "outfit")
      issue("modelAssetId", "Only outfit styling accepts a separate model reference.");
    if (input.model === "outfit" || input.model === "brand-model") {
      if (input.sourceAssetId) issue("sourceAssetId", "This tool uses its own inputs.");
    } else if (!input.sourceAssetId) issue("sourceAssetId", "Choose an approved source asset.");
    if (input.model === "reframe" && !reframeRatios.some((ratio) => ratio === input.ratio))
      issue("ratio", "Choose square, story or landscape framing.");
  });
export type GenerationInput = z.infer<typeof generationRequest>;
export type StudioQuote = {
  key: ModelKey;
  durationSeconds?: number;
  label: string;
  mode: StudioMode;
  estimatedUsd: number;
  credits: number | null;
  enabled: boolean;
  reason: string | null;
  billingRequired?: boolean;
  premium: boolean;
  requiresModel: boolean;
  minimumPlan: "starter" | "pro";
  maxOutputs: number;
};
export function findStudioQuote(quotes: readonly StudioQuote[], key: ModelKey, durationSeconds?: number) {
  return quotes.find(
    (quote) =>
      quote.key === key &&
      ((key !== "video-minimax" && !timedVideo(key)) || quote.durationSeconds === durationSeconds),
  );
}
export type PublicJob = {
  director?: DirectorBrief;
  modelKey?: ModelKey;
  onModelLook?: boolean;
  durationSeconds?: number;
  filmDirection?: FashionFilmDirection;
  script?: string;
  subtitleText?: string;
  subtitleCues?: import("./subtitles").Cue[];
  draftExpiresAt?:number;
  draftAssetId?:string;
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

import {
  modelKeys,
  type GenerationInput,
  type ModelKey,
  type StudioQuote,
} from "./fal-contract";

type Definition = {
  endpoint: string;
  label: string;
  micros: number;
  billingUnit: string;
  kind: "edit" | "tryon" | "video" | "concept";
  minimumPlan: "starter" | "pro";
  premium: boolean;
  commercial: boolean;
  maxOutputs: number;
};

export const models: Record<ModelKey, Definition> = {
  standard: {
    endpoint: "fal-ai/nano-banana/edit",
    label: "Standard photography",
    micros: 39800,
    billingUnit: "image",
    kind: "edit",
    minimumPlan: "starter",
    premium: false,
    commercial: true,
    maxOutputs: 1,
  },
  advanced: {
    endpoint: "fal-ai/nano-banana-2/edit",
    label: "Advanced photography · 1K",
    micros: 80000,
    billingUnit: "1K image",
    kind: "edit",
    minimumPlan: "pro",
    premium: true,
    commercial: true,
    maxOutputs: 1,
  },
  tryon: {
    endpoint: "fal-ai/image-apps-v2/virtual-try-on",
    label: "Virtual try-on",
    micros: 40000,
    billingUnit: "image",
    kind: "tryon",
    minimumPlan: "starter",
    premium: false,
    commercial: true,
    maxOutputs: 1,
  },
  "garment-transfer": {
    endpoint: "fal-ai/fashn/tryon/v1.6",
    label: "Specialized garment transfer",
    micros: 75000,
    billingUnit: "generation",
    kind: "tryon",
    minimumPlan: "pro",
    premium: true,
    commercial: true,
    maxOutputs: 1,
  },
  "video-standard": {
    endpoint: "fal-ai/kling-video/v2.5-turbo/standard/image-to-video",
    label: "Standard film · 5 seconds",
    micros: 210000,
    billingUnit: "5 seconds",
    kind: "video",
    minimumPlan: "pro",
    premium: false,
    commercial: true,
    maxOutputs: 1,
  },
  "video-pro": {
    endpoint: "fal-ai/kling-video/v2.5-turbo/pro/image-to-video",
    label: "Premium film · 5 seconds",
    micros: 350000,
    billingUnit: "5 seconds",
    kind: "video",
    minimumPlan: "pro",
    premium: true,
    commercial: true,
    maxOutputs: 1,
  },
  concept: {
    endpoint: "fal-ai/flux-1/schnell",
    label: "Text-to-image concept",
    micros: 3000,
    billingUnit: "megapixel",
    kind: "concept",
    minimumPlan: "starter",
    premium: false,
    commercial: true,
    maxOutputs: 1,
  },
};
type Config = Record<string, string | undefined>;
export function studioQuotes(env: Config, now = Date.now()): StudioQuote[] {
  const allowanceUsd = env.BRAND_GENERATION_CREDIT_USD ?? "0.05";
  const allowance = /^\d+(\.\d{1,6})?$/.test(allowanceUsd)
    ? Math.round(Number(allowanceUsd) * 1e6)
    : 0;
  const date = env.FAL_PRICING_VERIFIED_AT ?? "";
  const verified = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? Date.parse(date + "T00:00:00Z")
    : NaN;
  const priceFresh =
    Number.isFinite(verified) &&
    new Date(verified).toISOString().slice(0, 10) === date &&
    now >= verified &&
    now - verified <= 30 * 86400000;
  return modelKeys.map((key) => {
    const model = models[key];
    const reason =
      model.kind === "concept"
        ? "Concept-only endpoint. Product photography requires a garment reference."
        : env.ENABLE_BRAND_GENERATION !== "true" || !env.FAL_KEY?.trim()
          ? "Live brand generation is disabled."
          : env.BRAND_PROVIDER_PAUSED === "true"
            ? "Provider spending is paused."
            : env.NODE_ENV === "test"
              ? "Live generation is disabled during tests."
              : model.kind === "video" && env.ENABLE_VIDEO_GENERATION !== "true"
                ? "Video generation is disabled."
                : !priceFresh || allowance <= 0 || allowance > 50000
                  ? "Generation pricing needs verification."
                  : null;
    return {
      key,
      label: model.label,
      mode: model.kind === "video" ? "video" : "photography",
      estimatedUsd: model.micros / 1e6,
      credits:
        allowance > 0 && allowance <= 50000
          ? Math.ceil(model.micros / allowance)
          : null,
      enabled: !reason,
      reason,
      premium: model.premium,
      requiresModel: model.kind === "tryon",
      minimumPlan: model.minimumPlan,
      maxOutputs: model.maxOutputs,
    };
  });
}
export function submissionIssue(
  input: GenerationInput,
  quote: StudioQuote,
): string | null {
  if (!quote.enabled || quote.credits === null)
    return quote.reason ?? "Generation is unavailable.";
  if (
    input.confirmCredits !== quote.credits ||
    input.confirmUsd !== quote.estimatedUsd
  )
    return "Review the current generation price.";
  if (input.batch && !input.confirmBatch)
    return "Confirm this individual batch item.";
  if (quote.premium && !input.confirmPremium)
    return "Confirm premium generation.";
  if (quote.mode === "video" && (!input.confirmVideo || !input.sourceAssetId))
    return "Choose an approved still and confirm video generation.";
  if (
    (quote.requiresModel || input.talent === "My reference model") &&
    !input.modelAssetId
  )
    return "Choose an authorized model reference.";
  if (quote.mode === "video" && input.modelAssetId)
    return "Video uses the subject in the approved still.";
  if (quote.mode !== "video" && input.sourceAssetId)
    return "Photography uses the product's original photo.";
  return null;
}

export function providerInput(
  input: GenerationInput,
  product: { name: string; category: string },
  imageUrl: string,
  modelUrl?: string,
): Record<string, unknown> {
  if (input.model === "concept")
    throw new Error("Concept generation is unavailable.");
  if (input.model === "tryon" || input.model === "garment-transfer") {
    if (!modelUrl) throw new Error("A model reference is required.");
    return input.model === "tryon"
      ? {
          person_image_url: modelUrl,
          clothing_image_url: imageUrl,
          preserve_pose: true,
        }
      : {
          model_image: modelUrl,
          garment_image: imageUrl,
          category: "auto",
          mode: "balanced",
          num_samples: 1,
          output_format: "jpeg",
        };
  }
  const fidelity =
    "Preserve the original garment color, silhouette, fabric texture, pattern, logos, seams, buttons and zippers. Keep the original design intact. No added branding, lettering or graphic overlays.";
  if (models[input.model].kind === "video")
    return {
      image_url: imageUrl,
      duration: "5",
      prompt:
        input.motion +
        ". Keep the framing and subject of the approved source still. " +
        fidelity,
      negative_prompt:
        "warped garment, flicker, added text, logo changes, distorted hands",
    };
  const subject = modelUrl
    ? "Use the second image as the authorized model reference."
    : input.talent === "Synthetic adult model"
      ? "Create an original synthetic adult fashion model wearing the product."
      : "Show the garment without a model.";
  const prompt = [
    input.style +
      " fashion photograph of " +
      product.name.slice(0, 160) +
      " (" +
      product.category.slice(0, 80) +
      ").",
    "The first image is the merchant's product. " + subject,
    "Background: " + input.background + ".",
    "Lighting: " + input.lighting + ". Composition: " + input.composition + ".",
    fidelity,
  ].join(" ");
  const edit = {
    prompt,
    image_urls: modelUrl ? [imageUrl, modelUrl] : [imageUrl],
    aspect_ratio: input.ratio,
    output_format: "jpeg",
    num_images: 1,
    limit_generations: true,
  };
  return input.model === "advanced"
    ? {
        ...edit,
        resolution: "1K",
        enable_web_search: false,
        enable_image_search: false,
      }
    : edit;
}

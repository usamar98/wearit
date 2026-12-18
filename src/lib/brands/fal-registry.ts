import {
  isAdvancedModel,
  isFashionFilmModel,
  isImageUtility,
  supportsPhotoReference,
  modelKeys,
  type GenerationInput,
  type ModelKey,
  type StudioQuote,
} from "./fal-contract";
import { advancedPayload, type AdvancedReferences } from "./fal-advanced";
import { getMotionPreset } from "./motion-presets";
import { buildFashionFilmShots, fashionFilmDuration } from "./fashion-film";
import { miniMaxEndpoint, miniMaxMinSeconds, miniMaxMaxSeconds, miniMaxShotInput, planMiniMaxAd } from "./minimax-ad";
import type { Brief, Product } from "./content";
import { deskFormatLabels } from "./campaign-desk-options";
import type { BrandPlan } from "./plans";
import { bananaResolution, engineNames, isSpeechEngine, photoEngines, secondRange, secondsRates, timedVideo } from "./studio-engines";
import { castMember, previewPrompt, uploadedLocation, directorMotion } from "./fashion-director";
import { canonicalOrigin } from "../seo/environment";

type Definition = {
  endpoint: string;
  label: string;
  micros: number;
  billingUnit: string;
  kind: "edit" | "portrait" | "tryon" | "video" | "concept";
  minimumPlan: "starter" | "pro";
  premium: boolean;
  commercial: boolean;
  maxOutputs: number;
};

// Image estimates reserve a buffer for token-based editing, including scene references.
const banana = (key: "banana-3" | "banana-3-2k" | "banana-3-4k", micros: number): Definition => ({
  endpoint: "google/nano-banana-3/edit",
  label: photoEngines[key],
  micros,
  billingUnit: "estimated image",
  kind: "edit",
  minimumPlan: key === "banana-3" ? "starter" : "pro",
  premium: key !== "banana-3",
  commercial: true,
  maxOutputs: 1,
});
const film = (endpoint: string, label: string, micros: number, entry = false): Definition => ({
  endpoint,
  label,
  micros,
  billingUnit: "render",
  kind: "video",
  minimumPlan: entry ? "starter" : "pro",
  premium: !entry,
  commercial: true,
  maxOutputs: 1,
});
const kling45 = "kling/v4.5-preview/image-to-video";
const muse = "meta/muse-video-2/image-to-video";
export const models: Record<ModelKey, Definition> = {
  "banana-3": banana("banana-3", 80000),
  "banana-3-2k": banana("banana-3-2k", 110000),
  "banana-3-4k": banana("banana-3-4k", 190000),
  "video-muse": film(muse, engineNames["video-muse"], secondsRates["video-muse"], true),
  "video-kling45": film(kling45, engineNames["video-kling45"], secondsRates["video-kling45"]),
  "video-draft": film(kling45, engineNames["video-draft"], secondsRates["video-draft"]),
  "video-finish": film(
    "kling/v4.5-preview/draft-to-video",
    "Kling 4.5 · 1080p finish",
    secondsRates["video-finish"],
  ),
  "video-motion": film(
    "fal-ai/kling-video/v3/pro/motion-control",
    engineNames["video-motion"],
    secondsRates["video-motion"],
  ),
  // 10 s Muse + one minute Scribe. Voice adds up to 200 TTS characters and 10 s mux.
  "ugc-muse": film(muse, "Muse Video 2 · Talking creator", 808000, true),
  "ugc-voice": film(muse, "Muse Video 2 · Eleven v4 voiceover", 826000),
  standard: {
    endpoint: "fal-ai/nano-banana/edit",
    label: "Nano Banana · catalog edit",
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
    label: "Nano Banana 2 · 1K edit",
    micros: 80000,
    billingUnit: "1K image",
    kind: "edit",
    minimumPlan: "pro",
    premium: true,
    commercial: true,
    maxOutputs: 1,
  },
  editorial: {
    endpoint: "fal-ai/nano-banana-pro/edit",
    label: "Nano Banana Pro · 2K editorial",
    micros: 150000,
    billingUnit: "2K image",
    kind: "edit",
    minimumPlan: "pro",
    premium: true,
    commercial: true,
    maxOutputs: 1,
  },
  tryon: {
    endpoint: "fal-ai/image-apps-v2/virtual-try-on",
    label: "Virtual try-on · pose match",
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
    label: "FASHN v1.6 · detailed fit",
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
    label: "Kling 2.5 Turbo Standard · 5 seconds",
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
    label: "Kling 2.5 Turbo Pro · 5 seconds",
    micros: 350000,
    billingUnit: "5 seconds",
    kind: "video",
    minimumPlan: "pro",
    premium: true,
    commercial: true,
    maxOutputs: 1,
  },
  "video-cinema": {
    endpoint: "fal-ai/kling-video/v3/pro/image-to-video",
    label: "Kling 3 Pro · 5-second silent film",
    micros: 560000,
    billingUnit: "5 seconds, audio off",
    kind: "video",
    minimumPlan: "pro",
    premium: true,
    commercial: true,
    maxOutputs: 1,
  },
  "video-fashion-film": {
    endpoint: "fal-ai/kling-video/v3/pro/image-to-video",
    label: "Kling 3 Pro · 15-second fashion film",
    micros: 112000 * fashionFilmDuration,
    billingUnit: "15 seconds, audio off",
    kind: "video", minimumPlan: "pro", premium: true, commercial: true, maxOutputs: 1,
  },
  "video-fashion-film-audio": {
    endpoint: "fal-ai/kling-video/v3/pro/image-to-video",
    label: "Kling 3 Pro · 15-second spoken introduction",
    micros: 168000 * fashionFilmDuration,
    billingUnit: "15 seconds with native audio",
    kind: "video", minimumPlan: "pro", premium: true, commercial: true, maxOutputs: 1,
  },
  "video-minimax": {
    endpoint: miniMaxEndpoint, label: "MiniMax H3 Max · 1080p", micros: planMiniMaxAd(miniMaxMinSeconds).estimateMicros,
    billingUnit: "per generated second plus final assembly", kind: "video",
    minimumPlan: "pro", premium: true, commercial: true, maxOutputs: 1,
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
  "talking-ad": {
    endpoint: "fal-ai/kling-video/o3/standard/reference-to-video",
    label: "Kling O3 · 10-second talking ad",
    micros: 1120000,
    billingUnit: "10 seconds with sound",
    kind: "video", minimumPlan: "pro", premium: true, commercial: true, maxOutputs: 1,
  },
  "brand-model": {
    endpoint: "fal-ai/nano-banana-2",
    label: "Nano Banana 2 · brand model portrait",
    micros: 80000,
    billingUnit: "1K image",
    kind: "portrait", minimumPlan: "pro", premium: true, commercial: true, maxOutputs: 1,
  },
  outfit: {
    endpoint: "fal-ai/nano-banana-2/edit",
    label: "Nano Banana 2 · outfit styling",
    micros: 80000,
    billingUnit: "1K image",
    kind: "edit", minimumPlan: "pro", premium: true, commercial: true, maxOutputs: 1,
  },
  reframe: {
    endpoint: "fal-ai/image-editing/reframe",
    label: "Reframe · image outpainting",
    micros: 40000,
    billingUnit: "image",
    kind: "edit", minimumPlan: "starter", premium: false, commercial: true, maxOutputs: 1,
  },
  "background-remove": {
    endpoint: "fal-ai/bria/background/remove", label: "Bria · transparent product cutout",
    micros: 18000, billingUnit: "one image without a prompt",
    kind: "edit", minimumPlan: "starter", premium: false, commercial: true, maxOutputs: 1,
  },
  "image-upscale": {
    endpoint: "fal-ai/clarity-upscaler", label: "Clarity · 2× photo upscale",
    micros: 120000, billingUnit: "up to 4 output megapixels at $0.03/MP",
    kind: "edit", minimumPlan: "starter", premium: false, commercial: true, maxOutputs: 1,
  },
  "motion-transfer": {
    endpoint: "fal-ai/kling-video/v2.6/standard/motion-control",
    label: "Kling 2.6 Motion Control · up to 10 seconds",
    micros: 700000,
    billingUnit: "up to 10 seconds",
    kind: "video", minimumPlan: "pro", premium: true, commercial: true, maxOutputs: 1,
  },
  "video-upscale": {
    endpoint: "fal-ai/bytedance-upscaler/upscale/video",
    label: "ByteDance · 4K video upscale",
    micros: 288000,
    billingUnit: "up to 10 seconds, 4K at 30 fps",
    kind: "video", minimumPlan: "pro", premium: true, commercial: true, maxOutputs: 1,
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
  const dailyUsd = Number(env.BRAND_DAILY_GENERATION_USD || "1");
  const dailyMicros = Number.isFinite(dailyUsd) && dailyUsd > 0 ? Math.ceil(dailyUsd * 1e6) : 0;
  function quoteFor(key: ModelKey, micros: number, durationSeconds?: number): StudioQuote {
    const model = models[key];
    const reason =
      model.kind === "concept"
        ? "Concept-only endpoint. Product photography requires a garment reference."
        : env.ENABLE_BRAND_GENERATION !== "true"
          ? "Campaign generation is turned off in WearBrief."
          : !env.FAL_KEY?.trim()
            ? "WearBrief’s campaign generation provider has not been connected."
          : env.BRAND_PROVIDER_PAUSED === "true"
            ? "Provider spending is paused."
            : isImageUtility(key) && env.ENABLE_BRAND_IMAGE_UTILITIES !== "true"
              ? "Private AI image tools are paused."
            : env.NODE_ENV === "test"
              ? "Live generation is disabled during tests."
              : model.kind === "video" && env.ENABLE_VIDEO_GENERATION !== "true"
                ? "Video generation is disabled."
                : !priceFresh || allowance <= 0 || allowance > 50000
                  ? "Generation pricing needs verification."
                  : micros > dailyMicros
                    ? "This generation exceeds the configured daily generation spend limit."
                    : null;
    return {
      key,
      ...(durationSeconds !== undefined && { durationSeconds }),
      label: model.label,
      mode: model.kind === "video" ? "video" : "photography",
      estimatedUsd: micros / 1e6,
      credits:
        allowance > 0 && allowance <= 50000
          ? Math.ceil(micros / allowance)
          : null,
      enabled: !reason,
      reason,
      premium: model.premium,
      requiresModel: model.kind === "tryon",
      minimumPlan: model.minimumPlan,
      maxOutputs: model.maxOutputs,
    };
  }
  return modelKeys.flatMap(key => {
    if (timedVideo(key)) {
      const [min, max] = secondRange(key);
      return Array.from({ length: max - min + 1 }, (_, i) =>
        quoteFor(key, secondsRates[key] * (i + min), i + min),
      );
    }
    if (key !== "video-minimax") return [quoteFor(key, models[key].micros)];
    return Array.from({ length: miniMaxMaxSeconds - miniMaxMinSeconds + 1 }, (_, index) => {
      const seconds = miniMaxMinSeconds + index;
      return quoteFor(key, planMiniMaxAd(seconds).estimateMicros, seconds);
    });
  });
}
export function memberStudioPricing(
  env: Config, role: "owner" | "editor" | "viewer",
  wallet: { plan: BrandPlan | null; generation: number; complimentary: boolean },
) {
  const quotes = studioQuotes(env).map(quote => {
    if (!quote.enabled) return quote;
    if (role === "viewer") return { ...quote, enabled: false, reason: "Editing access is required to generate." };
    const billingReason =
      !wallet.plan ? "Choose a business package to generate."
        : quote.minimumPlan === "pro" && wallet.plan === "starter" ? "This model requires Brand Pro or Max."
        : !wallet.complimentary && quote.credits != null && quote.credits > wallet.generation
          ? "This model needs more generation credits than this workspace has." : null;
    return billingReason ? { ...quote, enabled: false, reason: billingReason, billingRequired: true } : quote;
  });
  return { quotes, generationCredits: wallet.generation, complimentary: wallet.complimentary };
}

export function submissionIssue(
  input: GenerationInput,
  quote: StudioQuote,
): string | null {
  if (!quote.enabled || quote.credits === null)
    return quote.reason ?? "Generation is unavailable.";
  if (
    input.model !== quote.key || input.durationSeconds !== quote.durationSeconds ||
    input.confirmCredits !== quote.credits ||
    input.confirmUsd !== quote.estimatedUsd
  )
    return "Review the current generation price.";
  if (input.batch && !input.confirmBatch)
    return "Confirm this individual batch item.";
  if (quote.premium && !input.confirmPremium)
    return "Confirm premium generation.";
  if (quote.mode === "video" && (!input.confirmVideo || !input.sourceAssetId))
    return input.model === "video-upscale" ? "Choose an approved video and confirm the upscale."
      : "Choose an approved still and confirm video generation.";
  if (
    (quote.requiresModel || input.talent === "My reference model") &&
    !input.modelAssetId
  )
    return "Choose an authorized model reference.";
  if (quote.mode === "video" && input.modelAssetId)
    return "Video uses the subject in the approved still.";
  if (quote.mode !== "video" && input.sourceAssetId && input.model !== "reframe" && !isImageUtility(input.model) &&
      (!supportsPhotoReference(input.model) || input.batch))
    return "Photography uses the product's original photo.";
  return null;
}

const photoDirection: Record<GenerationInput["style"], string> = {
  Catalog: "Make the garment easy to compare across a product grid. Use neutral color rendering, even exposure and a defined outline.",
  Studio: "Define the edges with a restrained fill and natural contact shadows. Keep the studio surfaces quiet.",
  Lifestyle: "Build a believable setting for wearing this item. Keep environmental detail out of the garment silhouette.",
  "On-model": "Show the garment's natural ease, hem position and how the fabric falls. Keep arms clear of the principal construction details.",
  "Luxury editorial": "Separate the garment tonally from the set, use a deliberate asymmetric frame and let the fabric retain its real finish.",
  Streetwear: "Use an urban editorial perspective with clean silhouette separation. Keep garment proportions true to the reference.",
  "Product close-up": "Frame one actually visible construction detail, such as a closure, seam, weave or print. Keep it sharply resolved with gentle falloff.",
  Seasonal: "Suggest the season through the setting and light. Preserve the garment's actual color and weight.",
  "Website hero": "Keep the product readable at banner size. Set the focal garment to one side and leave clean space for the site headline.",
  Collection: "Create one lookbook plate with consistent camera height, white balance and floor line suitable for neighboring products.",
};

type Garment = Pick<Product, "name" | "category"> & Partial<Pick<Product, "colors" | "materials" | "details">>;
type CreativeBrief = Partial<Pick<Brief, "platform" | "objective" | "style" | "direction" | "desk">>;

function field(value: unknown, limit: number) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, limit) : "";
}

export function providerInput(
  input: GenerationInput & { videoDirection?: string },
  product: Garment | null | undefined,
  imageUrl?: string,
  modelUrl?: string,
  brief?: CreativeBrief | null,
  references?: AdvancedReferences,
): Record<string, unknown> {
  if (isAdvancedModel(input.model)) {
    return advancedPayload(input.model, input, imageUrl, modelUrl, references);
  }
  if (input.model === "concept")
    throw new Error("Concept generation is unavailable.");
  if (!product || !imageUrl) throw new Error("A product photo is required.");
  const resolution =
    bananaResolution(input.model) ??
    (input.model === "editorial" ? "2K" : input.model === "advanced" ? "1K" : undefined);
  const photoOptions = bananaResolution(input.model)
    ? { resolution, enable_web_search: false, enable_image_search: false }
    : {};
  if (input.director && supportsPhotoReference(input.model)) {
    const preset = castMember(input.director.model);
    const portrait = preset ? new URL(preset.image, canonicalOrigin).href : modelUrl;
    const location = uploadedLocation(input.director);
    if (!portrait || (location && !references?.locationUrl))
      throw new Error("Select a model and location for the preview.");
    return {
      ...(resolution && { resolution, enable_web_search: false }),
      ...photoOptions,
      prompt: previewPrompt(input.director, product.name),
      image_urls: [imageUrl, portrait, ...(location ? [references!.locationUrl] : [])],
      aspect_ratio: input.director.ratio,
      output_format: "jpeg",
      num_images: 1,
      limit_generations: true,
    };
  }
  if (input.model === "video-finish") {
    if (!references?.draftId) throw new Error("An approved draft is required.");
    return { draft_id: references.draftId };
  }
  if (timedVideo(input.model) || isSpeechEngine(input.model)) {
    const direction = input.director
      ? directorMotion(input.director)
      : input.motionPrompt || getMotionPreset(input.motion).prompt;
    const action =
      input.model === "ugc-voice"
        ? "Silent fashion B-roll for voiceover. No speaking or lip motion. Show the fabric, adjust the cuff, then step back and turn slowly."
        : input.model === "ugc-muse"
          ? "Creator films a candid try-on facing camera. Natural gestures, clear voice, lips synchronized. Speak only this exact line once: " +
            JSON.stringify(input.script)
          : input.model === "video-motion"
            ? "Match the reference performer's timing, poses and footwork. " + direction
            : direction;
    const prompt = [
      action,
      "Keep the same adult, exact outfit, pattern, color, seams and hem. Natural fabric response, stable face and continuous grounded footwork. No captions, graphics or added logos.",
    ].join(" ");
    if (input.model === "video-motion") {
      if (!references?.motionUrl) throw new Error("Choose a motion clip.");
      return {
        image_url: imageUrl,
        video_url: references.motionUrl,
        character_orientation: "video",
        keep_original_sound: false,
        prompt,
      };
    }
    if (input.model === "video-muse" || isSpeechEngine(input.model))
      return { image_url: imageUrl, prompt, duration: input.durationSeconds ?? 10, resolution: "720p" };
    return {
      prompt,
      start_image_url: imageUrl,
      duration: input.durationSeconds,
      resolution: input.model === "video-draft" ? "480p" : "1080p",
    };
  }
  if (input.model === "video-minimax") {
    if (!input.adPrompt || !input.durationSeconds) throw new Error("Supply an ad brief and its duration.");
    const { shotSeconds } = planMiniMaxAd(input.durationSeconds);
    return miniMaxShotInput({
      productName: product.name, adPrompt: input.adPrompt, campaignDirection: input.videoDirection, imageUrl, index: 0,
      shotCount: shotSeconds.length, durationSeconds: shotSeconds[0],
    });
  }
  if (isFashionFilmModel(input.model)) {
    if (!input.filmDirection || (input.filmDirection === "product-intro") !== (input.model === "video-fashion-film-audio"))
      throw new Error("The film direction must match the confirmed audio price.");
    const shots = buildFashionFilmShots(input.filmDirection, product.name, input.filmScript);
    const spokenBrief = brief?.desk?.format === "talking-creator" ? brief.desk : undefined;
    if (spokenBrief) {
      shots[0].prompt += [
        spokenBrief.hook && "Opening hook: " + spokenBrief.hook,
        spokenBrief.location && "Campaign setting: " + spokenBrief.location,
        spokenBrief.prompt && "Creative direction: " + spokenBrief.prompt,
      ].filter(Boolean).map(line => " " + line).join("");
    }
    return {
      start_image_url: imageUrl,
      duration: String(fashionFilmDuration),
      generate_audio: input.model === "video-fashion-film-audio",
      shot_type: "customize",
      multi_prompt: shots,
      negative_prompt: "sliding feet, mannequin poses, broken anatomy, duplicate limbs, identity drift, fabric flicker, shifting prints, invented garment details, added text, watermarks",
    };
  }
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
          mode: "quality",
          num_samples: 1,
          output_format: "jpeg",
        };
  }
  const garment = [
    field(product.name, 160), field(product.category, 80), field(product.colors, 120),
    field(product.materials, 160), field(product.details, 220),
  ].filter(Boolean).join(" / ");
  const desk = brief?.desk;
  const campaign = [field(brief?.platform, 35), field(brief?.objective, 70), field(brief?.style, 80),
    (!desk || models[input.model].kind === "video") && field(brief?.direction, 260)]
    .filter(Boolean).join(" / ");
  const fidelity = "Use the photographed garment as the source of truth. Preserve color, cut, seam positions, closures, print scale and existing lettering. Keep real texture visible. Add no new lettering, logos or sales graphics.";
  if (models[input.model].kind === "video") {
    return {
      ...(input.model === "video-cinema" ? { start_image_url: imageUrl, generate_audio: false } : { image_url: imageUrl }),
      ...(input.model === "video-pro" && references?.endFrameUrl ? { tail_image_url: references.endFrameUrl } : {}),
      duration: "5",
      prompt: [
        "Five-second single take. " + (field(input.motionPrompt, 400) || getMotionPreset(input.motion).prompt),
        "Maintain the approved still's subject, lighting and styling. No cut or invented reverse view.",
        "Product reference: " + garment + ".", campaign && "Creative brief: " + campaign + ".", fidelity,
      ].filter(Boolean).join(" "),
      negative_prompt:
        "flicker, texture crawling, shifting seams, altered logos, warped hands, jump cuts, text overlays",
    };
  }
  const subject = modelUrl
    ? "Use the second image as the authorized model reference."
    : input.talent === "Synthetic adult model"
      ? "Create an original synthetic adult fashion model wearing the product."
      : "Show the garment without a model.";
  const prompt = [
    "Produce one " + input.style + " fashion photograph. The first image is the merchant's garment. " + subject,
    "Product reference: " + garment + ".",
    campaign && "Campaign direction (visual mood only): " + campaign + ".",
    "Background: " + (desk?.location || input.background) + ".",
    desk && "Prepare this photograph for the campaign format: " + deskFormatLabels[desk.format] + ".",
    desk?.hook && "Frame the product for this opening hook: " + desk.hook,
    desk?.prompt && "Merchant's creative direction for the photograph: " + desk.prompt,
    input.photoPrompt && "Photographer's direction: " + field(input.photoPrompt, 400),
    "Lighting: " + input.lighting + ". Composition: " + input.composition + " in " + input.ratio + ".",
    photoDirection[input.style],
    fidelity,
  ].filter(Boolean).join(" ");
  const edit = {
    ...photoOptions,
    prompt,
    image_urls: modelUrl ? [imageUrl, modelUrl] : [imageUrl],
    aspect_ratio: input.ratio,
    output_format: "jpeg",
    num_images: 1,
    limit_generations: true,
  };
  if (input.model === "editorial") return { ...edit, resolution: "2K", enable_web_search: false };
  return input.model === "advanced"
    ? {
        ...edit,
        resolution: "1K",
        enable_web_search: false,
        enable_image_search: false,
      }
    : edit;
}

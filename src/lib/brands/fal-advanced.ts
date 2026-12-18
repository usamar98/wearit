import type { AdvancedModelKey, GenerationInput } from "./fal-contract";

export type AdvancedReferences = {
  locationUrl?: string;
  garmentUrls?: string[];
  motionUrl?: string;
  draftId?: string;
  endFrameUrl?: string;
};

const singlePhoto = {
  resolution: "1K",
  output_format: "jpeg",
  num_images: 1,
  limit_generations: true,
  enable_web_search: false,
  enable_image_search: false,
} as const;

export function advancedPayload(
  model: AdvancedModelKey,
  input: GenerationInput,
  sourceUrl?: string,
  modelUrl?: string,
  references?: AdvancedReferences,
): Record<string, unknown> {
  if (model === "brand-model") {
    const traits = input.modelTraits;
    if (!traits) throw new Error("Describe the adult model you want to cast.");
    return {
      ...singlePhoto,
      aspect_ratio: "4:5",
      prompt: [
        "Photograph one newly imagined adult fashion model for a reusable casting reference.",
        `Adult age range: ${traits.age}. Body type: ${traits.bodyType}. Appearance: ${traits.appearance}. Hair: ${traits.hair}.`,
        "Use a three-quarter length front-facing pose, face clearly visible, neutral expression, minimal makeup and simple fitted neutral clothing.",
        "Use an evenly lit, plain studio backdrop. Retain natural skin texture and individual features. Deliver a single portrait without lettering or graphics.",
      ].join(" "),
    };
  }
  if (!sourceUrl) throw new Error("Choose a source asset.");
  switch (model) {
    case "background-remove":
      return {image_url:sourceUrl};
    case "image-upscale":
      return {image_url:sourceUrl,upscale_factor:2,creativity:0.15,resemblance:0.9,enable_safety_checker:true};
    case "talking-ad": {
      if (!input.script) throw new Error("Enter a short spoken script.");
      return {
        image_urls: [sourceUrl], duration: "10", aspect_ratio: "9:16",
        generate_audio: true, enable_safety_checker: true,
        prompt: [
          "Use @Image1 as the appearance reference for a ten-second vertical fashion ad. Keep the same adult presenter, garment and setting.",
          "Film a candid creator try-on at eye level. Begin looking directly into the lens with the mouth visible. Show the garment worn throughout. Lightly touch a visible edge, turn slightly to show the fit and return to camera. Preserve the texture, shape and colors exactly.",
          "Use a conversational voice and synchronize mouth movement to every word. Leave a natural pause at punctuation. No captions, graphics, filters or cuts.",
          "Speak the following quoted dialogue exactly once, with no additional dialogue, narration, music, text overlays or invented claims:",
          JSON.stringify(input.script),
        ].join(" "),
      };
    }
    case "outfit": {
      const extras = references?.garmentUrls;
      if (!extras?.length || extras.length !== input.outfitProductIds?.length || extras.some((url) => !url))
        throw new Error("A source photo is required for each selected garment.");
      if (input.modelAssetId && !modelUrl) throw new Error("The selected model reference is missing.");
      const garments = [sourceUrl, ...extras];
      return {
        ...singlePhoto,
        aspect_ratio: input.ratio,
        image_urls: modelUrl ? [...garments, modelUrl] : garments,
        prompt: [
          `Style the garments in the first ${garments.length} reference photographs together as one outfit on one adult model. Each photograph supplies one real product.`,
          modelUrl ? "Use the final image only for the model's identity and build. Replace its existing clothing with the supplied outfit."
            : "Cast one original synthetic adult model.",
          "Show the entire styled outfit, including visible layers, hems and shoes. Match the cut, fit, prints, fasteners, knit structure, color and labels of each source garment.",
          `Create a full-length ${input.style} photograph. Background: ${input.background}. Lighting: ${input.lighting}. No collage, lettering or added sales graphics.`,
        ].join(" "),
      };
    }
    case "reframe":
      return { image_url: sourceUrl, aspect_ratio: input.ratio, output_format: "jpeg" };
    case "motion-transfer":
      if (!references?.motionUrl) throw new Error("Choose a motion reference video.");
      return {
        image_url: sourceUrl, video_url: references.motionUrl, character_orientation: "image",
        keep_original_sound: false, enable_safety_checker: true,
        prompt: "Transfer the reference movement to the fashion model in the image. Keep the subject's identity, garment silhouette, prints, texture, colors and original setting consistent in every frame.",
      };
    case "video-upscale":
      return {
        video_url: sourceUrl, target_resolution: "4k", target_fps: 30,
        enhancement_tier: "standard", enhancement_preset: "aigc", fidelity: "high",
      };
  }
}

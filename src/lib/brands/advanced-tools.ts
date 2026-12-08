import type { Asset } from "./content";

export const advancedTools = [
  { key: "talking-ad", path: "studio/talking-ads", label: "Talking ad", action: "Generate talking ad" },
  { key: "brand-model", path: "studio/brand-models", label: "Brand model", action: "Generate brand model" },
  { key: "outfit", path: "studio/outfit-photos", label: "Outfit photo", action: "Generate outfit photo" },
  { key: "reframe", path: "studio/media-tools", label: "Reframe photo", action: "Extend photo" },
  { key: "background-remove", path: "studio/media-tools", label: "Remove background", action: "Remove background" },
  { key: "image-upscale", path: "studio/media-tools", label: "Upscale photo", action: "Upscale photo" },
  { key: "motion-transfer", path: "studio/media-tools", label: "Transfer motion", action: "Transfer motion" },
  { key: "video-upscale", path: "studio/media-tools", label: "Upscale video", action: "Upscale video" },
] as const;

export type AdvancedTool = (typeof advancedTools)[number];

export function supportsVideoTool(asset: Asset, minSeconds = 0) {
  const seconds = asset.metadata?.durationSeconds;
  return asset.approved && asset.kind === "video" && asset.mime === "video/mp4" &&
    (typeof seconds !== "number" || (seconds > 0 && seconds >= minSeconds && seconds <= 10));
}

export function advancedTool(value?: string): AdvancedTool {
  const key = value === "upscale" ? "video-upscale" : value;
  return advancedTools.find(tool => tool.key === key) ?? advancedTools[0];
}

import type { Asset } from "./content";

export function isMicroLook(asset: Asset) {
  if (asset.kind !== "image" || !asset.mime.startsWith("image/") || !asset.metadata?.jobId) return false;
  const { provider, model, style, composition, syntheticModel, modelAssetId } = asset.metadata;
  if (provider !== "fal" || composition === "Flat lay") return false;
  if (model === "tryon" || model === "garment-transfer" || model === "outfit") return true;
  return (model === "standard" || model === "advanced" || model === "editorial") &&
    (style === "On-model" || syntheticModel === true || typeof modelAssetId === "string");
}

import type { CampaignPackage } from "./campaign-package";

const kinds = ["image", "carousel"] as const;
type PackKind = typeof kinds[number];

export type MicroPackStatus = {
  primaryRevision: number;
  designs: { kind: PackKind; ready: boolean; variant: number | null }[];
  video: string | null;
};

export function hasApprovedPackPhoto(record: CampaignPackage, photo: string) {
  return record.brief.sourceAssetId === photo && record.assets.some(asset =>
    asset.id === photo && asset.approved && asset.kind === "image" && asset.mime.startsWith("image/"));
}

function savedDesign(record: CampaignPackage, kind: PackKind, photo: string) {
  return record.designs.find(slot => slot.kind === kind && slot.approved
    && slot.design.cards.length >= (kind === "image" ? 1 : 3)
    && slot.design.cards.every(card => card.photo === photo));
}

function packVideo(record: CampaignPackage, photo: string, video?: string) {
  return record.assets.find(asset => asset.kind === "video" && asset.mime === "video/mp4"
    && asset.approved && asset.metadata?.campaignId === record.id
    && asset.metadata?.sourceId === photo && (!video || asset.id === video));
}

export function microPackStatus(record: CampaignPackage, photo: string, primaryRevision: number): MicroPackStatus {
  return {
    primaryRevision,
    designs: kinds.map(kind => {
      const existing = savedDesign(record, kind, photo);
      if (existing) return { kind, ready: true, variant: existing.variant ?? 1 };
      // Allocate an unused slot so preparing a pack cannot replace another saved ad or draft.
      const used = new Set(record.designs.filter(slot => slot.kind === kind).map(slot => slot.variant ?? 1));
      const limit = record.supportsVariants ? 12 : 1;
      for (let variant = 1; variant <= limit; variant++) {
        if (!used.has(variant)) return { kind, ready: false, variant };
      }
      return { kind, ready: false, variant: null };
    }),
    video: packVideo(record, photo)?.id ?? null,
  };
}

export function completeMicroPack(record: CampaignPackage, photo: string, video?: string): CampaignPackage | null {
  if (!hasApprovedPackPhoto(record, photo)) return null;
  const image = savedDesign(record, "image", photo);
  const carousel = savedDesign(record, "carousel", photo);
  const clip = packVideo(record, photo, video);
  if (!image || !carousel || !clip) return null;
  const assetIds = new Set([photo, clip.id, image.design.logo, carousel.design.logo]);
  return {
    id: record.id, name: record.name, brief: record.brief,
    designs: [image, carousel], assets: record.assets.filter(asset => asset.approved && assetIds.has(asset.id)),
  };
}

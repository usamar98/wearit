import type { CampaignDeskChoices } from "./campaign-desk-options";

export type HookPreview = "fabric-first" | "first-turn" | "in-hand" | "detail-reveal";
export type LocationPreview = "daylight-studio" | "city-street" | "dressing-room" | "boutique" | "open-landscape" | "window-lit-loft";
type PreviewMap<Key extends string> = Partial<Record<Key, `/${string}`>>;

// Locally cached WearBrief studio photographs used as framing references.
// An unmapped direction keeps its icon instead of implying a matching shoot.
export const campaignDeskPreviews: {
  formats: PreviewMap<CampaignDeskChoices["format"]>;
  hooks: PreviewMap<HookPreview>;
  locations: PreviewMap<LocationPreview>;
} = {
  formats: {
    creator: "/studio-scroll/knit-interior.webp",
    "outfit-reveal": "/studio-scroll/knit-street.webp",
    "styling-demo": "/studio-scroll/shirt-studio.webp",
    runway: "/home-studio/ivory-blazer-model.webp",
    editorial: "/home-studio/motion-poster.webp",
    showcase: "/home-studio/garment-detail.webp",
    photography: "/studio-scroll/knit-studio.webp",
    image: "/home-studio/winter-campaign.webp",
    carousel: "/home-studio/evening-campaign.webp",
  },
  hooks: {
    "fabric-first": "/home-studio/garment-detail.webp",
    "detail-reveal": "/studio-scroll/knit-studio.webp",
    "first-turn": "/home-studio/ivory-blazer-model.webp",
  },
  locations: {
    "daylight-studio": "/studio-scroll/knit-studio.webp",
    "city-street": "/studio-scroll/knit-street.webp",
  },
};

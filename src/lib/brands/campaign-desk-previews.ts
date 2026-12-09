import type { CampaignDeskChoices } from "./campaign-desk-options";

export type HookPreview = "fabric-first" | "first-turn" | "in-hand" | "detail-reveal";
export type LocationPreview = "daylight-studio" | "city-street" | "dressing-room" | "boutique" | "open-landscape" | "window-lit-loft";
type PreviewMap<Key extends string> = Partial<Record<Key, `/${string}`>>;

// Put an image in public/campaign-examples, then add its path below.
// For example, locations: { "daylight-studio": "/campaign-examples/daylight-studio.webp" }.
// Unset entries display their existing icon.
export const campaignDeskPreviews: {
  formats: PreviewMap<CampaignDeskChoices["format"]>;
  hooks: PreviewMap<HookPreview>;
  locations: PreviewMap<LocationPreview>;
} = {
  formats: {},
  hooks: {},
  locations: {},
};

export const campaigns = {
  "winter-2026": {
    title: "The Holiday Edit",
    detail: "is here",
    href: "/christmas-party-outfits",
    secondary: "Explore occasion looks",
    secondaryHref: "/new-years-eve-outfits",
    journal: "Winter style journal",
    edition: "2026",
    collection: "Seasonal lookbook",
    firstStory: 0,
  },
  evergreen: {
    title: "The Style Journal",
    detail: "",
    href: "/old-money-outfits",
    secondary: "Explore occasion looks",
    secondaryHref: "/ai-fashion-stylist",
    journal: "Style journal",
    edition: "Everyday dressing",
    collection: "Style lookbook",
    firstStory: 2,
  },
} as const;
export type CampaignId = keyof typeof campaigns;
export type Campaign = (typeof campaigns)[CampaignId];
export const campaignIds = Object.keys(campaigns) as [
  CampaignId,
  ...CampaignId[],
];
export const isCampaignId = (value: unknown): value is CampaignId =>
  typeof value === "string" && Object.hasOwn(campaigns, value);

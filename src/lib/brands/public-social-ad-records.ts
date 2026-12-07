import type { PublicAdMedia } from "./public-ad-types";

type ArchivedSocialCampaign = {
  id: string;
  platform: "Meta" | "TikTok";
  advertiser: string;
  caption: string;
  tags: string;
  markets: string[];
  source: string;
  media: PublicAdMedia;
};

export const socialCampaigns: ArchivedSocialCampaign[] = [
  {
    id: "meta:marame-knitwear",
    platform: "Meta",
    advertiser: "Marame",
    caption: "Fine-knit crewneck jumper and classic tapered chinos",
    tags: "knitwear sweater menswear trousers pants outfit",
    markets: ["GB"],
    source: "https://www.fundalmedia.dk/cases/marame",
    media: { kind: "image", url: "https://www.fundalmedia.dk/img/creative-marame-1.jpg" },
  },
  {
    id: "tiktok:bee-inspired-cargos",
    platform: "TikTok",
    advertiser: "Bee Inspired",
    caption: "Styling black cargo pants",
    tags: "streetwear cargo pants trousers menswear styling outfit",
    markets: ["GB"],
    source: "https://ads.tiktok.com/business/en-GB/inspiration/bee-inspired-tiktok-success-story",
    media: { kind: "video", url: "https://lf-tt4b.tiktokcdn.com/obj/i18nblog/tt4b_cms/en-US/tipdilz7wysq-4taSu8WZJVwGY2tKeZaSQc.mp4" },
  },
  {
    id: "tiktok:moncler-bubble-up",
    platform: "TikTok",
    advertiser: "Moncler",
    caption: "The Moncler Bubble Up jacket challenge",
    tags: "jacket coat outerwear winter monclerbubbleup hashtag challenge",
    markets: ["FR", "IT"],
    source: "https://ads.tiktok.com/business/en-US/inspiration/moncler-236?redirected=1",
    media: { kind: "video", url: "https://lf-tt4b.tiktokcdn.com/obj/i18nblog/tt4b_cms/en-US/tipdilz7wysq-1NF79ao9KiKKrXv1ayLI3s.mp4" },
  },
];

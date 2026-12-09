import { defaultBrief, type Brief, type Kit } from "./content";
import { campaignDeskSchema, type CampaignDeskChoices } from "./campaign-desk-options";
import { saveWorkspace, workspaceHref } from "./merchant-journey";

export type { CampaignDeskChoices } from "./campaign-desk-options";

const outputs = {
  creator: "Video", runway: "Video", editorial: "Video", intro: "Video",
  image: "Static ad", carousel: "Carousel", photography: "Product photography",
} as const;

const placements = {
  "9:16": "Stories & Reels", "4:5": "Portrait feed", "1:1": "Square feed", "16:9": "Landscape banner",
} as const;

type Draft = {
  workspace: string;
  kit: Kit;
  campaignId: string;
  productId: string;
  assetId: string;
  existingProduct: boolean;
  productName: string;
  choices: CampaignDeskChoices;
};

export async function saveCampaignDesk({ workspace, kit, campaignId, productId, assetId, existingProduct, productName, choices }: Draft) {
  const desk = campaignDeskSchema.parse(choices);
  const output = outputs[desk.format];
  const brief: Brief = {
    ...defaultBrief, desk, outputs: [output], format: placements[desk.ratio],
    platform: kit.platforms[0] || defaultBrief.platform, audience: kit.audience, voice: kit.voice,
    style: kit.photography || defaultBrief.style, cta: kit.cta || defaultBrief.cta,
    direction: [desk.hook, desk.location, desk.prompt].filter(Boolean).join("\n"),
  };
  const saved = await saveWorkspace({
    action: "deskCampaign", workspace, campaign: campaignId, product: productId, asset: assetId,
    name: productName.trim(), existingProduct, brief,
  });
  if (desk.modelId || output === "Product photography") {
    return workspaceHref("studio/photography", workspace, {
      campaign: saved.id, ...(desk.modelId && { model: desk.modelId, setup: "on-model" }),
    });
  }
  const studio = output === "Video" ? "video-ads" : output === "Carousel" ? "carousel-ads" : "image-ads";
  return workspaceHref("studio/" + studio, workspace, { campaign: saved.id, source: assetId, ...(output === "Video" && { format: "minimax" }) });
}

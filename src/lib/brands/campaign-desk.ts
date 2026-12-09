import { defaultBrief, type Brief, type Kit } from "./content";
import { campaignDeskSchema, deskStartsWithPhoto, deskVideoStudioFormat, isDeskVideo, type CampaignDeskChoices } from "./campaign-desk-options";
import { saveWorkspace, workspaceHref } from "./merchant-journey";

export type { CampaignDeskChoices } from "./campaign-desk-options";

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
  briefEdits?: Pick<Brief, "objective" | "cta">;
};

export async function saveCampaignDesk({ workspace, kit, campaignId, productId, assetId, existingProduct, productName, choices, briefEdits }: Draft) {
  const desk = campaignDeskSchema.parse(choices);
  const output = isDeskVideo(desk.format) ? "Video" : desk.format === "image" ? "Static ad" : desk.format === "carousel" ? "Carousel" : "Product photography";
  const brief: Brief = {
    ...defaultBrief, desk, outputs: [output], format: placements[desk.ratio],
    platform: kit.platforms[0] || defaultBrief.platform, audience: kit.audience, voice: kit.voice,
    style: kit.photography || defaultBrief.style, cta: kit.cta || defaultBrief.cta,
    ...briefEdits,
    direction: [desk.hook, desk.location, desk.prompt].filter(Boolean).join("\n"),
  };
  const saved = await saveWorkspace({
    action: "deskCampaign", workspace, campaign: campaignId, product: productId, asset: assetId,
    name: productName.trim(), existingProduct, brief,
  });
  if (deskStartsWithPhoto(desk)) {
    return workspaceHref("studio/photography", workspace, {
      campaign: saved.id, ...((desk.modelId || desk.studioModel || desk.format === "talking-creator") && { setup: "on-model" }),
      ...(desk.modelId && { model: desk.modelId }),
    });
  }
  const studio = output === "Video" ? "video-ads" : output === "Carousel" ? "carousel-ads" : "image-ads";
  return workspaceHref("studio/" + studio, workspace, { campaign: saved.id, source: assetId, ...(output === "Video" && { format: deskVideoStudioFormat(desk.format) }) });
}

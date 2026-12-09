import { z } from "zod";

export const campaignDeskSchema = z.object({
  format: z.enum(["creator", "runway", "editorial", "intro", "image", "carousel", "photography"]),
  modelId: z.uuid().optional(),
  hook: z.string().trim().max(160),
  location: z.string().trim().max(160),
  prompt: z.string().trim().max(600),
  ratio: z.enum(["9:16", "16:9", "1:1", "4:5"]),
  duration: z.number().int().min(5).max(30),
});

export type CampaignDeskChoices = z.infer<typeof campaignDeskSchema>;

export const deskFormatLabels = {
  creator: "Creator try-on", runway: "Runway walk", editorial: "Editorial film", intro: "Spoken product intro",
  image: "Image ad", carousel: "Carousel ad", photography: "Product photography",
} satisfies Record<CampaignDeskChoices["format"], string>;

export function isDeskVideo(format: CampaignDeskChoices["format"]) {
  return format === "creator" || format === "runway" || format === "editorial" || format === "intro";
}

const videoDirections = {
  creator: "Film a creator trying on the garment. Use a natural handheld viewpoint, show the fit as they move, and finish on the styled look.",
  runway: "Follow the model walking in the garment, track the stride and fabric movement, then hold on the final runway turn.",
  editorial: "Film an editorial sequence. Move from a deliberate pose to a close-up of the fabric, then reveal the full silhouette.",
  intro: "Have the presenter address the camera with a brief spoken introduction to the product, demonstrate a visible feature and finish on its fit. Synchronize the voice and lips.",
};

export function deskVideoDirection(desk: CampaignDeskChoices) {
  if (!isDeskVideo(desk.format)) return undefined;
  return [
    videoDirections[desk.format],
    desk.hook && "Opening hook for the start of the ad: " + desk.hook,
    desk.location && "Location throughout the ad: " + desk.location,
  ].filter(Boolean).join("\n");
}

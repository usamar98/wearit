import { z } from "zod";
import { getMotionPreset, motionLibrary } from "./motion-presets";
import { fashionFilmDuration } from "./fashion-film";
import { findStudioQuote, type StudioQuote } from "./fal-contract";

export const campaignDeskSchema = z.object({
  format: z.enum(["creator", "runway", "editorial", "intro", "image", "carousel", "photography",
    "outfit-reveal", "talking-creator", "styling-demo", "showcase"]),
  modelId: z.uuid().optional(),
  studioModel: z.literal(true).optional(),
  motion: z.enum(motionLibrary.map(item => item.name)).optional(),
  hook: z.string().trim().max(160),
  location: z.string().trim().max(160),
  prompt: z.string().trim().max(600),
  ratio: z.enum(["9:16", "16:9", "1:1", "4:5"]),
  duration: z.number().int().min(5).max(30),
});

export type CampaignDeskChoices = z.infer<typeof campaignDeskSchema>;

export const deskFormatLabels = {
  creator: "Creator try-on", runway: "Runway walk", editorial: "Cinematic advertising", intro: "Spoken product intro",
  "outfit-reveal": "Outfit reveal", "talking-creator": "Talking creator", "styling-demo": "Styling demonstration",
  showcase: "Product showcase",
  image: "Image ad", carousel: "Carousel ad", photography: "Product photography",
} satisfies Record<CampaignDeskChoices["format"], string>;

export function isDeskVideo(format: CampaignDeskChoices["format"]) {
  return format !== "image" && format !== "carousel" && format !== "photography";
}

export function deskStartsWithPhoto(desk: CampaignDeskChoices) {
  return !!desk.modelId || !!desk.studioModel || desk.format === "photography";
}

export function deskVideoStudioFormat(format: CampaignDeskChoices["format"]) {
  return format === "talking-creator" ? "product-intro" : "minimax";
}

export function deskGenerationEstimate(desk: CampaignDeskChoices, quotes: StudioQuote[]) {
  const steps: { label: string; quote?: StudioQuote }[] = [];
  if (deskStartsWithPhoto(desk)) steps.push({ label: "Product photograph", quote: findStudioQuote(quotes, "standard") });
  if (isDeskVideo(desk.format)) {
    steps.push(desk.format === "talking-creator"
      ? { label: `Spoken film · ${fashionFilmDuration}s`, quote: findStudioQuote(quotes, "video-fashion-film-audio") }
      : { label: `Fashion film · ${desk.duration}s`, quote: findStudioQuote(quotes, "video-minimax", desk.duration) });
  }
  return steps;
}

const videoDirections = {
  creator: "Film a creator trying on the garment. Use a natural handheld viewpoint, show the fit as they move, and finish on the styled look.",
  runway: "Follow the model walking in the garment, track the stride and fabric movement, then hold on the final runway turn.",
  editorial: "Film an editorial sequence. Move from a deliberate pose to a close-up of the fabric, then reveal the full silhouette.",
  intro: "Have the presenter address the camera with a brief spoken introduction to the product, demonstrate a visible feature and finish on its fit. Synchronize the voice and lips.",
  "outfit-reveal": "Begin on a visible detail, then widen to reveal the complete styled outfit. Hold on its full silhouette.",
  "styling-demo": "Show one simple styling adjustment the source garment supports, such as turning its cuff, and hold on the finished look.",
  showcase: "Feature the product itself. Move from its overall silhouette to one visible construction detail, then finish with a clean product view.",
  "talking-creator": "A presenter speaks to camera, demonstrates a visible garment detail, then turns to show the fit.",
};

export function deskVideoDirection(desk: CampaignDeskChoices) {
  if (!isDeskVideo(desk.format)) return undefined;
  return [
    videoDirections[desk.format],
    desk.hook && "Opening hook for the start of the ad: " + desk.hook,
    desk.location && "Location throughout the ad: " + desk.location,
    desk.motion && "Motion direction: " + getMotionPreset(desk.motion).prompt,
  ].filter(Boolean).join("\n");
}

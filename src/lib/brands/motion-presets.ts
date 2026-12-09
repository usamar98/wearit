// The previews are first-frame composition references from WearBrief's sample wardrobe.
const blazer = "/home-studio/ivory-blazer-model.webp";
const detail = "/home-studio/garment-detail.webp";
const coat = "/editorial/winter-edit.webp";
const street = "/editorial/off-duty.webp";
const evening = "/editorial/holiday-party.webp";
type Reference = { name: string; prompt: string; thumbnail: string; framing: string };

export const motionLibrary = [
  { name: "Slow camera push-in", thumbnail: blazer, framing: "Waist-up portrait", prompt: "Start on the supplied frame. Advance slowly on a fixed axis, with the garment at the center of attention. Ease into a steady final frame." },
  { name: "Gentle side pan", thumbnail: coat, framing: "Portrait with side space", prompt: "Move a short distance laterally at a constant height. Retain the source angle and keep the garment inside the frame throughout." },
  { name: "Product detail reveal", thumbnail: detail, framing: "Visible garment detail", prompt: "Start on the supplied composition. Move closer to one visible seam, closure, or surface detail; end with that same detail in focus." },
  { name: "Fashion editorial movement", thumbnail: evening, framing: "Three-quarter portrait", prompt: "Use a restrained camera drift. If a person is present, allow only a subtle weight shift. Keep the garment's silhouette legible and finish still." },
  { name: "Runway walk", thumbnail: blazer, framing: "Full-length front view", prompt: "Track backward at the model's pace for two measured steps. Keep both shoulders, the hem and the shoes in frame. Settle on the front silhouette." },
  { name: "Slow studio turn", thumbnail: blazer, framing: "Full-length studio portrait", prompt: "Hold the camera at waist height while the model turns slightly toward the key light and rests. Show the existing lapel and side seam." },
  { name: "Outfit reveal", thumbnail: street, framing: "Full outfit with room below the hem", prompt: "Start with the supplied look in view. Ease back to give the outfit breathing room. The model shifts weight once and holds the final pose." },
  { name: "Fabric movement", thumbnail: evening, framing: "Draped fabric on a model", prompt: "Lock the camera. A gentle draft lifts only the loose edge of the garment and lets it settle. Keep weight, weave and print registration steady." },
  { name: "Product close-up", thumbnail: detail, framing: "Close-up with a visible fastening", prompt: "Slide sideways along the visible fastening at a constant distance. Retain the original thread, fasteners and material grain in sharp focus." },
  { name: "Luxury editorial motion", thumbnail: evening, framing: "Three-quarter editorial portrait", prompt: "Make a shallow camera arc toward the lit shoulder. Hold the neckline and drape in focus while the subject breathes naturally." },
  { name: "Streetwear walk", thumbnail: street, framing: "Full-length street portrait", prompt: "Follow one relaxed forward step from a low, steady angle. Keep the layers distinct and the feet planted convincingly as the subject stops." },
  { name: "Subtle camera push", thumbnail: coat, framing: "Waist-up coat portrait", prompt: "Creep forward almost imperceptibly. Keep the subject still and finish on the texture of the collar in the existing light." },
  { name: "Lifestyle product showcase", thumbnail: coat, framing: "Garment worn in its setting", prompt: "Drift a little with the subject as they turn toward daylight. Keep the featured garment in focus while the surroundings stay secondary." },
  { name: "Full outfit presentation", thumbnail: blazer, framing: "Head-to-toe portrait", prompt: "Hold the full outfit in frame. The model moves one foot forward and lowers an arm to show the outfit's fit. Preserve the source camera height." },
  { name: "Minimal motion", thumbnail: detail, framing: "Still life or fabric close-up", prompt: "Keep the shot nearly still. Allow a minute shift in reflected light across the fabric while every garment edge holds its position." },
  { name: "Collection teaser", thumbnail: street, framing: "Layered look", prompt: "Draw the eye through the layers already in the photograph with a slow tilt from collar toward hem. End on the strongest visible material contrast." },
  { name: "Product-detail focus", thumbnail: detail, framing: "Two visible fabric details", prompt: "Keep the camera fixed. Pull focus from the nearest visible stitch to a second detail behind it and hold the second focal plane." },
  { name: "Social media reel", thumbnail: evening, framing: "Vertical portrait with safe margins", prompt: "Begin with a short, smooth push toward the featured garment and ease to a stable hold. Keep the outfit centered for a vertical crop." },
  { name: "Cinematic campaign", thumbnail: coat, framing: "Environmental portrait", prompt: "Make one slow lateral tracking movement, using foreground depth from the existing scene. Let the model turn slightly toward the light for the final frame." },
] as const satisfies readonly Reference[];

export const motionNames = motionLibrary.map(item => item.name);
export type MotionName = (typeof motionLibrary)[number]["name"];
export function getMotionPreset(name: string) {
  return motionLibrary.find(item => item.name === name) ?? motionLibrary[0];
}

export function motionRecommendation(name: string): { model: "video-cinema" | "video-pro" | "video-standard"; ratio: string } {
  const active = ["Runway walk", "Streetwear walk", "Slow studio turn", "Fabric movement", "Social media reel"];
  const editorial = ["Cinematic campaign", "Fashion editorial movement", "Luxury editorial motion", "Slow camera push-in"];
  const model = editorial.includes(name) ? "video-cinema" : active.includes(name) ? "video-pro" : "video-standard";
  const ratio = active.includes(name) ? "9:16" : name === "Cinematic campaign" ? "16:9" : "4:5";
  return { model, ratio };
}

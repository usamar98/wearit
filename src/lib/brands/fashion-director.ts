import { z } from "zod";
import { getMotionPreset } from "./motion-presets";

// These are studio-owned portraits. Only their IDs ever come from the browser.
export const cast = [
  { id: "elena", name: "Elena", image: "/home-studio/ivory-blazer-model.webp" },
  { id: "maya", name: "Maya", image: "/studio-scroll/knit-studio.webp" },
  { id: "nia", name: "Nia", image: "/editorial/after-dark.webp" },
  { id: "kai", name: "Kai", image: "/studio-scroll/jacket-studio.webp" },
  { id: "noah", name: "Noah", image: "/editorial/off-duty.webp" },
  { id: "isaiah", name: "Isaiah", image: "/studio-scroll/shirt-studio.webp" },
] as const;
export const locations = [
  {
    id: "paris",
    name: "Paris street",
    image: "/editorial/winter-edit.webp",
    scene:
      "Parisian limestone facades, wide empty sidewalk and long afternoon shadows",
  },
  {
    id: "lounge",
    name: "Hotel lounge",
    image: "/editorial/holiday-party.webp",
    scene:
      "Luxury hotel lounge, dark wood, softly lit wall sconces and a polished floor",
  },
  {
    id: "studio",
    name: "Ivory studio",
    image: "/studio-scroll/knit-studio.webp",
    scene:
      "Warm ivory cyclorama with soft directional studio light and a gentle floor shadow",
  },
  {
    id: "loft",
    name: "Sunlit loft",
    image: "/studio-scroll/knit-interior.webp",
    scene:
      "Minimal loft, cream walls, natural wood floor and diffuse light from a tall window",
  },
  {
    id: "garden",
    name: "Garden path",
    image: "/editorial/winter-wedding.webp",
    scene:
      "Winding garden path, quiet greenery and filtered sunlight near dusk",
  },
  {
    id: "terrace",
    name: "Courtyard",
    image: "/events/brunch.webp",
    scene:
      "A pale stone courtyard shaded by flowering wisteria in spring daylight",
  },
] as const;
export const directorShots = [
  { id: "runway", name: "Runway walk", motion: "Runway walk" },
  { id: "editorial", name: "Editorial", motion: "Fashion editorial movement" },
  { id: "luxury", name: "Luxury ad", motion: "Luxury editorial motion" },
  { id: "street", name: "Streetwear", motion: "Streetwear walk" },
  { id: "reveal", name: "Outfit reveal", motion: "Outfit reveal" },
  { id: "custom", name: "Custom", motion: "Full outfit presentation" },
] as const;
export const directorLengths = [5, 10, 15, 20, 25, 30] as const;
export const directorBriefSchema = z
  .object({
    model: z.union([z.enum(cast.map((item) => item.id)), z.uuid()]),
    location: z.union([
      z.enum(locations.map((item) => item.id)),
      z.uuid(),
      z.literal("custom"),
    ]),
    place: z.string().trim().max(140).optional(),
    shot: z.enum(directorShots.map((item) => item.id)),
    prompt: z.string().trim().max(300),
    ratio: z.enum(["9:16", "16:9"]),
    seconds: z.union(directorLengths.map((s) => z.literal(s))),
  })
  .strict()
  .refine(
    (value) =>
      value.location === "custom" ? !!value.place : value.place === undefined,
    "Describe your custom location.",
  )
  .refine(
    (value) => value.shot !== "custom" || !!value.prompt,
    "Describe the movement for a custom video.",
  );
export type DirectorBrief = z.infer<typeof directorBriefSchema>;
export const defaultDirectorBrief: DirectorBrief = {
  model: "elena",
  location: "paris",
  shot: "runway",
  prompt: "",
  ratio: "9:16",
  seconds: 5,
};
export const castMember = (id: string) => cast.find((item) => item.id === id);
export const locationPreset = (id: string) =>
  locations.find((item) => item.id === id);
export const shotPreset = (id: string) =>
  directorShots.find((item) => item.id === id) || directorShots[0];
export function uploadedLocation(brief: DirectorBrief) {
  return !locationPreset(brief.location) && brief.location !== "custom"
    ? brief.location
    : undefined;
}

export function directorVideoModel(brief: DirectorBrief) {
  return brief.seconds === 5 ? "video-standard" : "video-minimax";
}

export function directorMotion(brief: DirectorBrief) {
  const shot = shotPreset(brief.shot);
  const direction = brief.prompt.trim() || getMotionPreset(shot.motion).prompt;
  return (shot.id === "custom" ? "" : shot.name + ". ") + direction;
}

export function directorVideoFields(brief: DirectorBrief) {
  const motion = shotPreset(brief.shot).motion;
  const prompt = directorMotion(brief);
  return brief.seconds === 5
    ? { model: "video-standard" as const, motion, motionPrompt: prompt }
    : {
        model: "video-minimax" as const,
        motion,
        adPrompt: prompt,
        durationSeconds: brief.seconds,
      };
}

// Compare parsed values, not JSONB key order. A changed scene needs its own approval.
export function matchesDirectorPreview(saved: unknown, brief: DirectorBrief) {
  const parsed = directorBriefSchema.safeParse(saved);
  return (
    parsed.success &&
    JSON.stringify(parsed.data) ===
      JSON.stringify(directorBriefSchema.parse(brief))
  );
}

export function previewPrompt(brief: DirectorBrief, product: string) {
  const scene = locationPreset(brief.location)?.scene || brief.place;
  return [
    "Create one photorealistic full-length opening frame for a fashion film.",
    "Image 1 is the exact garment " +
      JSON.stringify(product.slice(0, 120)) +
      ". Dress the adult in this garment. Preserve the cut, fabric, print, color, seams, hem and every visible fastening.",
    "Use image 2 only for the adult model's identity, proportions, complexion and hair. Ignore their clothing, pose and background.",
    scene
      ? "Set the scene in " + JSON.stringify(scene) + "."
      : "Recreate the setting, perspective and light of image 3. Ignore all people, clothing, signage and text in that location reference.",
    "Match subject lighting, scale and contact shadows to the setting. Show one person from head to shoes with room to move. Keep face and garment clear.",
    "Stage only the first instant of this movement: " +
      JSON.stringify(directorMotion(brief)) +
      ".",
    "Natural proportions and hands. One still image, no montage, motion blur, text overlays or extra logos.",
  ].join(" ");
}

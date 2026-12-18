import type { GenerationInput } from "@/lib/brands/fal-contract";

type Photo = Pick<
  GenerationInput,
  "style" | "lighting" | "composition" | "background" | "talent"
>;
type Base = { id: string; label: string; image: string; focus: string };
export type PhotoStyle = Base & Photo & { mode: "photo" };
export type MotionStyle = Base & {
  mode: "video";
  motion: GenerationInput["motion"];
};
const portrait = {
  mode: "photo",
  talent: "Synthetic adult model",
  composition: "Full-length portrait",
} as const;

export const presets: (PhotoStyle | MotionStyle)[] = [
  {
    ...portrait,
    id: "studio",
    label: "Studio portrait",
    image: "/studio-scroll/jacket-studio.webp",
    focus: "50% 9%",
    style: "On-model",
    background: "Warm ivory seamless",
    lighting: "Studio softbox",
  },
  {
    mode: "video",
    id: "walk",
    label: "Street walk",
    image: "/editorial/off-duty.webp",
    focus: "50% 20%",
    motion: "Streetwear walk",
  },
  {
    ...portrait,
    id: "evening",
    label: "After dark",
    image: "/editorial/after-dark.webp",
    focus: "52% 16%",
    style: "Luxury editorial",
    background: "Evening interior with warm, defocused lights",
    lighting: "Hard directional",
    composition: "Waist-up",
  },
  {
    mode: "video",
    id: "cinema",
    label: "Cinematic pan",
    image: "/editorial/winter-edit.webp",
    focus: "70% 50%",
    motion: "Cinematic campaign",
  },
  {
    ...portrait,
    id: "natural",
    label: "Window light",
    image: "/studio-scroll/knit-interior.webp",
    focus: "50% 10%",
    style: "Lifestyle",
    background: "Indoor daylight",
    lighting: "Window light",
    composition: "Waist-up",
  },
  {
    mode: "video",
    id: "runway",
    label: "Runway walk",
    image: "/home-studio/ivory-blazer-model.webp",
    focus: "50% 3%",
    motion: "Runway walk",
  },
  {
    ...portrait,
    id: "creator",
    label: "Creator try-on",
    image: "/studio-scroll/knit-studio.webp",
    focus: "50% 9%",
    style: "Lifestyle",
    background: "Indoor daylight",
    lighting: "Window light",
    composition: "Waist-up",
  },
  {
    ...portrait,
    id: "outdoor",
    label: "Golden hour",
    image: "/editorial/winter-wedding.webp",
    focus: "50% 18%",
    style: "Seasonal",
    background: "Natural landscape",
    lighting: "Golden hour",
  },
  {
    mode: "video",
    id: "turn",
    label: "Studio turn",
    image: "/studio-scroll/shirt-studio.webp",
    focus: "50% 10%",
    motion: "Slow studio turn",
  },
  {
    ...portrait,
    id: "still",
    label: "Flat lay",
    image: "/studio-scroll/knit-flat.webp",
    focus: "50% 50%",
    style: "Catalog",
    background: "Warm ivory seamless",
    lighting: "Soft daylight",
    composition: "Flat lay",
    talent: "Garment only",
  },
  {
    mode: "video",
    id: "detail",
    label: "Fabric in motion",
    image: "/home-studio/garment-detail.webp",
    focus: "50% 48%",
    motion: "Fabric movement",
  },
  {
    ...portrait,
    id: "city",
    label: "City editorial",
    image: "/studio-scroll/knit-street.webp",
    focus: "50% 13%",
    style: "Streetwear",
    background: "City street",
    lighting: "Soft daylight",
  },
  {
    mode: "video",
    id: "push",
    label: "Slow push-in",
    image: "/editorial/holiday-party.webp",
    focus: "50% 16%",
    motion: "Slow camera push-in",
  },
];
export const photos = presets.filter((p) => p.mode === "photo");
export const motions = presets.filter((p) => p.mode === "video");

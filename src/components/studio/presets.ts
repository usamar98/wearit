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
  film: string;
  ad: { collection: string; title: string; headlineAt: number; shopAt: number };
};
// Each preview uses the same film in the library and the video editor.
function film(id: string, ad: MotionStyle["ad"]) {
  return {
    id,
    mode: "video" as const,
    film: "ad-" + id,
    image: "/studio-films/ad-" + id + ".webp",
    focus: "50% 35%",
    ad,
  };
}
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
    ...film("walk", {
      collection: "Essentials",
      title: "Off duty",
      headlineAt: 1.1,
      shopAt: 6.1,
    }),
    label: "Street walk",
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
    ...film("cinema", {
      collection: "Dresses",
      title: "In the rain",
      headlineAt: 3.15,
      shopAt: 6.65,
    }),
    label: "Cinematic pan",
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
    ...film("runway", {
      collection: "Occasionwear",
      title: "In silver",
      headlineAt: 2.5,
      shopAt: 6.25,
    }),
    label: "Runway walk",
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
    ...film("turn", {
      collection: "After hours",
      title: "Night drive",
      headlineAt: 3.4,
      shopAt: 7,
    }),
    label: "Studio turn",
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
    ...film("detail", {
      collection: "The collection",
      title: "Soft layers",
      headlineAt: 2.25,
      shopAt: 6.95,
    }),
    label: "Fabric in motion",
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
    ...film("push", {
      collection: "Outerwear",
      title: "The winter edit",
      headlineAt: 1.65,
      shopAt: 7.5,
    }),
    label: "Slow push-in",
    motion: "Slow camera push-in",
  },
];
export const photos = presets.filter((p) => p.mode === "photo");
export const motions = presets.filter((p) => p.mode === "video");

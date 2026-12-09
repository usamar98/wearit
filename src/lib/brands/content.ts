import { z } from "zod";
import { campaignDeskSchema } from "./campaign-desk-options";
import { campaignCopy, initialCopyDirection } from "./copy";
export const formats = {
  "Square feed": [1080, 1080],
  "Portrait feed": [1080, 1350],
  "Stories & Reels": [1080, 1920],
  "Landscape banner": [1200, 628],
  "Pinterest pin": [1000, 1500],
} as const;
export const platforms = [
  "Instagram",
  "Facebook",
  "TikTok",
  "Pinterest",
  "Website",
  "Generic",
] as const;
export const objectives = [
  "Product sales",
  "New collection launch",
  "Brand awareness",
  "Seasonal promotion",
  "Product announcement",
  "Retargeting creative",
  "Social media content",
] as const;
export const fonts = [
  "DM Sans",
  "Instrument Serif",
  "Georgia",
  "Arial",
] as const;
export const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const short = z.string().trim().max(160);
const paragraph = z.string().trim().max(1400);
const link = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(1000)]);
export const kitSchema = z.object({
  businessType: z
    .enum([
      "Boutique",
      "Online clothing store",
      "Independent label",
      "Manufacturer",
      "Marketing team",
      "Other",
    ])
    .optional(),
  firstOutput: z
    .enum(["Static ad", "Product photography", "Video", "Carousel"])
    .optional(),
  name: short.min(1),
  website: link,
  primary: color,
  secondary: color,
  font: z.enum(fonts),
  voice: short,
  audience: paragraph,
  positioning: paragraph,
  photography: paragraph,
  cta: short,
  platforms: z.array(z.enum(platforms)).max(6),
  logo_id: z.uuid().nullable(),
});
export const productSchema = z.object({
  name: short.min(1),
  sku: short.default(""),
  description: paragraph.default(""),
  category: short.default(""),
  colors: short.default(""),
  materials: short.default(""),
  details: paragraph.default(""),
  product_url: link.default(""),
  price_cents: z
    .number()
    .int()
    .nonnegative()
    .max(100000000)
    .nullable()
    .default(null),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .default("USD"),
  asset_id: z.uuid().nullable().default(null),
});
export const briefSchema = z.object({
  desk: campaignDeskSchema.optional(),
  sourceAssetId: z.uuid().optional(),
  researchReferences: z.array(z.object({
    id: z.uuid(),
    platform: z.enum(["meta", "tiktok"]),
    adId: z.string().min(1).max(120),
    advertiser: z.string().max(200),
  })).max(24).optional(),
  objective: z.enum(objectives),
  platform: z.enum(platforms),
  audience: paragraph,
  voice: short,
  country: short,
  language: short.min(1),
  style: short,
  offer: short,
  cta: short.min(1),
  format: z.enum(
    Object.keys(formats) as [keyof typeof formats, ...(keyof typeof formats)[]],
  ),
  outputs: z
    .array(
      z.enum([
        "Static ad",
        "Product photography",
        "Video",
        "Carousel",
        "Lifestyle",
        "Product demonstration",
        "Promotion",
        "Advertising copy",
      ]),
    )
    .min(1)
    .max(8),
  direction: paragraph,
  experiments: z.array(short).max(8),
  verified: z.literal(true),
  price: short.default(""),
});
export type Kit = z.infer<typeof kitSchema>;
export type Product = z.infer<typeof productSchema> & { id: string };
export type Brief = z.infer<typeof briefSchema>;
export type Asset = {
  id: string;
  name: string;
  kind: string;
  approved: boolean;
  mime: string;
  metadata?: Record<string, unknown>;
};
export const defaultKit: Kit = {
  name: "",
  website: "",
  primary: "#172b24",
  secondary: "#f4eee3",
  font: "Instrument Serif",
  voice: "",
  audience: "",
  positioning: "",
  photography: "",
  cta: "Shop the collection",
  platforms: [],
  logo_id: null,
};
export const defaultBrief: Brief = {
  objective: "Product sales",
  platform: "Instagram",
  audience: "",
  voice: "",
  country: "",
  language: "English",
  style: "Editorial",
  offer: "",
  cta: "Shop the collection",
  format: "Portrait feed",
  outputs: ["Static ad"],
  direction: "",
  experiments: [],
  verified: true,
  price: "",
};
export const templates = [
  // Name, collection, layout, paper, ink, photograph share, reversed layout.
  ["Maison", "Luxury", "panel", "#22231e", "#f4ebda", 0.6, false],
  ["Gallery label", "Minimal", "label", "#f4f0e8", "#171d19", 0.55, false],
  ["After hours", "Streetwear", "overlay", "#17151c", "#f5dab5", 0.58, false],
  ["Track club", "Sportswear", "split", "#cbe85c", "#173526", 0.55, true],
  [
    "First edition",
    "Product launch",
    "panel",
    "#512d37",
    "#f9e9d7",
    0.57,
    true,
  ],
  ["Winter light", "Seasonal", "label", "#eef0ea", "#263532", 0.64, true],
  ["Field notes", "New collection", "split", "#294a39", "#f7eacc", 0.47, false],
  ["Object study", "Product focus", "panel", "#d8c6b3", "#2c221e", 0.67, false],
  ["Sunday studio", "Minimal", "split", "#ede3d1", "#302f28", 0.62, false],
  ["Night shift", "Streetwear", "label", "#342d42", "#eeeafa", 0.51, true],
  ["Coastal line", "Luxury", "split", "#d2e0dc", "#163b42", 0.49, true],
  ["Interval", "Sportswear", "overlay", "#142d32", "#e0ff7c", 0.62, true],
  ["December edit", "Seasonal", "panel", "#562431", "#fff0dd", 0.65, true],
  ["Fresh cut", "New collection", "label", "#d2e5c6", "#223522", 0.65, false],
  ["Debut", "Product launch", "overlay", "#312d2b", "#ffffff", 0.49, false],
  [
    "Silhouette",
    "Women's collection",
    "split",
    "#eee0d6",
    "#35242b",
    0.58,
    true,
  ],
  [
    "Tailoring notes",
    "Men's collection",
    "label",
    "#e5e7e2",
    "#202d35",
    0.61,
    false,
  ],
  ["Race day", "Activewear", "panel", "#192c36", "#edf582", 0.68, true],
  ["Gift counter", "Christmas gifting", "label", "#f7efe4", "#592d34", 0.66, false],
  ["Midnight satin", "New Year’s partywear", "overlay", "#231f30", "#fcf2e2", 0.72, true],
  ["Stockroom edit", "Boxing Day sale", "split", "#f3cdb1", "#291e18", 0.52, true],
  ["First fitting", "Bridal", "panel", "#eee9df", "#302c29", 0.64, false],
  ["Travel wardrobe", "Resort collection", "split", "#e2e8df", "#253f37", 0.59, true],
] as const;
const assetRef = z.union([
  z.uuid(),
  z.enum(["demo-editorial", "demo-winter", "demo-party"]),
]);
export const cardSchema = z.object({
  title: short.min(1),
  caption: paragraph,
  offer: short,
  cta: short,
  photo: assetRef.nullable(),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  zoom: z.number().min(1).max(3),
  headlineTop: z.number().min(0.04).max(0.6).optional(),
  headlineWidth: z.number().min(0.5).max(1).optional(),
  headlineX: z.number().min(0).max(1).optional(),
  buttonX: z.number().min(0).max(1).optional(),
});
export const designSchema = z.object({
  template: z
    .number()
    .int()
    .min(0)
    .max(templates.length - 1),
  format: briefSchema.shape.format,
  font: z.enum(fonts),
  background: color,
  ink: color,
  align: z.enum(["left", "center", "right"]),
  size: z.number().min(0.5).max(1.6),
  logo: z.uuid().nullable(),
  logoCorner: z.enum(["Top left", "Top right", "Bottom left", "Bottom right"]),
  logoFront: z.boolean(),
  logoScale: z.number().min(0.5).max(2).optional(),
  brand: short,
  cards: z.array(cardSchema).min(1).max(10),
  copy: paragraph,
  script: paragraph,
  hooks: paragraph,
  variations: paragraph,
  videoIds: z.array(z.uuid()).max(4).default([]),
});
export type Design = z.infer<typeof designSchema>;
export type Campaign = {
  id: string;
  name: string;
  product_id: string;
  brief: Brief;
  design: Design | null;
  approved: boolean;
  revision: number;
};
function startingTemplate(product: Product, brief: Brief) {
  const garment = [product.category, product.name, brief.style].join(" ").toLowerCase();
  let name: (typeof templates)[number][0] = "Object study";
  if (brief.objective === "New collection launch" || brief.objective === "Product announcement") name = "Fresh cut";
  else if (/activewear|sportswear|training|athletic|running/.test(garment)) name = "Track club";
  else if (/streetwear|hoodie|graphic tee/.test(garment)) name = "After hours";
  else if (/blazer|tailor|suit|tuxedo/.test(garment)) name = "Tailoring notes";
  else if (brief.format === "Stories & Reels" || brief.platform === "TikTok") name = "Gallery label";
  else if (brief.offer || brief.objective === "Seasonal promotion") name = "First edition";
  return templates.findIndex(template => template[0] === name);
}
export function firstDesign(kit: Kit, product: Product, brief: Brief): Design {
  const { copy, hooks, script, variations, caption } = campaignCopy(product, brief, initialCopyDirection(product, brief));
  return {
    template: startingTemplate(product, brief),
    format: brief.format,
    font: kit.font,
    background: kit.primary,
    ink: kit.secondary,
    align: "left",
    size: 1,
    logo: kit.logo_id,
    logoCorner: "Top right",
    logoFront: true,
    brand: kit.name,
    cards: [
      {
        title: product.name,
        caption,
        offer: [brief.price, brief.offer]
          .filter(Boolean)
          .join(" · ")
          .slice(0, 160),
        cta: brief.cta,
        photo: product.asset_id,
        x: 0.5,
        y: 0.5,
        zoom: 1,
      },
    ],
    copy, hooks, script, variations,
    videoIds: [],
  };
}
export const demoPhotos: Record<string, string> = {
  "demo-editorial": "/editorial/off-duty.webp",
  "demo-winter": "/editorial/winter-edit.webp",
  "demo-party": "/editorial/holiday-party.webp",
};
export function carouselDesign(design: Design, product: Product): Design {
  if (design.cards.length !== 1) return design;
  const first = design.cards[0];
  const detailTitle = [product.materials, product.colors, product.category]
    .find(value => value?.trim() && value.length <= 65) || "A closer look";
  const detailCaption = [product.details, product.description, product.colors]
    .find(value => value?.trim() && value !== detailTitle) || product.name;
  return {
    ...design,
    cards: [
      first,
      {
        ...first,
        title: detailTitle,
        caption: detailCaption,
        cta: "",
        offer: "",
        zoom: 1.5,
      },
      {
        ...first,
        title: first.offer || "The full silhouette",
        caption: [product.name, product.colors].filter(Boolean).join(" · ").slice(0, 1400),
        offer: "",
        zoom: 1,
      },
    ],
  };
}
export function isCampaignPhoto(
  asset: Asset,
  product: { id: string; asset_id?: string | null },
  campaignId?: string,
) {
  return asset.approved && asset.mime.startsWith("image/") &&
    ((asset.kind === "product" && asset.id === product.asset_id) ||
      (["image", "design"].includes(asset.kind) &&
        asset.metadata?.productId === product.id &&
        (!campaignId || !asset.metadata.campaignId || asset.metadata.campaignId === campaignId)));
}

export function designFromPhoto(design: Design, photo?: string): Design {
  if (!photo || design.cards.every(card => card.photo === photo)) return design;
  return { ...design, cards: design.cards.map(card => ({ ...card, photo })) };
}

export function assetUrl(workspace: string, id: string) {
  return workspace
    ? "/api/brands/assets/" +
        encodeURIComponent(id) +
        "?workspace=" +
        encodeURIComponent(workspace)
    : demoPhotos[id] || "";
}

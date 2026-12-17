import { z } from "zod";
import { safeLink } from "../wardrobe/rules";

export const kinds = [
  "Dress",
  "Top",
  "Jacket",
  "Trousers",
  "Shoes",
  "Bag",
  "Jewelry",
  "Other",
] as const;
export type Kind = (typeof kinds)[number];
const cents = z.number().int().min(0).max(10000000);
const https = z.string().refine((url) => Boolean(safeLink(url)));
export const productSchema = z.object({
  name: z.string().trim().min(1).max(140),
  cents: cents.nullable(),
  tile: z.number().int().min(0).max(15).optional(),
  source: z.enum(["Sample", "Estimate", "Manual", "Listing", "Retailer"]),
  url: https.optional(),
  image: https.optional(),
  merchant: z.string().max(100).optional(),
  checked: z.iso.datetime().optional(),
  arrives: z.iso.date().optional(),
  shipping: cents.nullable().optional(),
  size: z.string().max(36).optional(),
  fitting: z.enum(["tops", "bottoms", "one-pieces"]).optional(),
});
export const rowSchema = z.object({
  kind: z.enum(kinds),
  item: productSchema,
  alternative: productSchema.optional(),
  owned: z.boolean(),
});
export const draftSchema = z
  .object({
    id: z.uuid(),
    title: z.string().trim().min(1).max(65),
    theme: z.number().int().min(0).max(3),
    budget: cents.min(1),
    reserve: cents,
    date: z.union([z.literal(""), z.iso.date()]),
    size: z.string().trim().max(20),
    shoeSize: z.string().trim().max(15),
    flats: z.boolean(),
    pieces: z.array(rowSchema).min(1).max(8),
    inspiration: z.boolean().default(false),
  })
  .refine((x) => x.budget >= x.reserve);
export type Draft = z.infer<typeof draftSchema>;
export type Piece = z.infer<typeof rowSchema>;
export type Product = z.infer<typeof productSchema>;
type Sample = {
  title: string;
  image: string;
  alt: string;
  prices: [Kind, string, number, string, number][];
};
export const examples: Sample[] = [
  {
    title: "Dinner date",
    image: "/editorial/holiday-party.webp",
    alt: "Burgundy velvet dress with gold jewelry at dinner",
    prices: [
      ["Dress", "Velvet mini dress", 82, "Burgundy wrap dress", 52],
      ["Shoes", "Black strap heels", 46, "Black flats", 28],
      ["Bag", "Champagne clutch", 36, "Satin pouch", 18],
      ["Jewelry", "Gold hoops", 14, "Mini hoops", 8],
    ],
  },
  {
    title: "Wedding guest",
    image: "/editorial/winter-wedding.webp",
    alt: "Olive satin dress at a garden wedding",
    prices: [
      ["Dress", "Olive satin midi", 84, "Green slip dress", 56],
      ["Shoes", "Nude sandals", 32, "Ballet flats", 24],
      ["Bag", "Black top-handle bag", 28, "Black clutch", 15],
      ["Jewelry", "Pearl drops", 16, "Pearl studs", 8],
    ],
  },
  {
    title: "City brunch",
    image: "/home-studio/ivory-blazer-model.webp",
    alt: "Belted ivory blazer with tonal trousers",
    prices: [
      ["Jacket", "Belted blazer", 64, "Linen blazer", 45],
      ["Trousers", "Ivory trousers", 42, "Cream pants", 26],
      ["Shoes", "Gold ballet flats", 34, "Tan flats", 20],
      ["Jewelry", "Gold cuff", 16, "Chain bracelet", 8],
    ],
  },
  {
    title: "Weekend plans",
    image: "/editorial/off-duty.webp",
    alt: "Black jacket over a cream knit and tan chinos",
    prices: [
      ["Jacket", "Black suede jacket", 68, "Canvas jacket", 42],
      ["Top", "Cream knit", 32, "Ribbed sweater", 22],
      ["Trousers", "Tan chinos", 36, "Slim chinos", 24],
      ["Shoes", "Brown loafers", 48, "Suede slip-ons", 28],
    ],
  },
];
export function sample(theme: number, id: string): Draft {
  const { title, prices } = examples[theme];
  return {
    id,
    theme,
    title,
    budget: 15000,
    reserve: 1000,
    size: "",
    shoeSize: "",
    date: "",
    flats: false,
    inspiration: false,
    pieces: prices.map(([kind, name, value, alt, low], i) => ({
      kind,
      item: { name, cents: value * 100, tile: theme * 4 + i, source: "Sample" },
      alternative: { name: alt, cents: low * 100, source: "Sample" },
      owned: i === [1, 2, 3, 0][theme],
    })),
  };
}
export function usd(c: number | null) {
  return c === null
    ? "Price needed"
    : new Intl.NumberFormat("en-US", {
        currency: "USD",
        style: "currency",
        minimumFractionDigits: c % 100 ? 2 : 0,
      }).format(c / 100);
}
export function total(d: Draft) {
  const missing = d.pieces.filter((p) => !p.owned);
  const items = missing.reduce((a, p) => a + (p.item.cents ?? 0), 0);
  const shipping = missing.reduce((a, p) => a + (p.item.shipping ?? 0), 0);
  const unknown = missing.some((p) => p.item.cents === null);
  const remaining = unknown ? null : d.budget - items - shipping - d.reserve;
  return { items, shipping, remaining, missing, unknown };
}
export function swap(p: Piece): Piece {
  return p.alternative && !p.owned
    ? { ...p, item: p.alternative, alternative: p.item }
    : p;
}
export function withBudget(d: Draft): Draft {
  const n = total(d).remaining;
  if (n === null || n >= 0) return d;
  const pieces = d.pieces.slice();
  const cost = (p: Product) => (p.cents ?? 0) + (p.shipping ?? 0);
  const choices = pieces
    .map((p, i) => ({
      i,
      saving:
        !p.owned && p.alternative?.cents != null
          ? cost(p.item) - cost(p.alternative)
          : 0,
    }))
    .filter((x) => x.saving > 0)
    .sort((a, b) => b.saving - a.saving);
  let gap = -n;
  for (const { i, saving } of choices) {
    pieces[i] = swap(pieces[i]);
    gap -= saving;
    if (gap <= 0) break;
  }
  return { ...d, pieces };
}
export function downloadText(d: Draft) {
  const t = total(d);
  return [
    "WearBrief · " + d.title,
    "Budget " + usd(d.budget),
    ...t.missing.map(({ item: i }) =>
      [
        i.name,
        usd(i.cents),
        i.source,
        i.merchant,
        i.size,
        i.arrives && "Delivery by " + i.arrives,
        i.url,
      ]
        .filter(Boolean)
        .join(" · "),
    ),
    "Items " + (t.unknown ? "incomplete" : usd(t.items)),
    "Known delivery " + usd(t.shipping),
    "Tax and delivery buffer " + usd(d.reserve),
    t.remaining === null
      ? "Total incomplete"
      : usd(Math.abs(t.remaining)) +
        (t.remaining < 0 ? " over budget" : " left"),
    "Check prices and availability with each retailer.",
  ].join("\n");
}

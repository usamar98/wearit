import { z } from "zod";
import {
  productSchema,
  kinds,
  type Draft,
  type Product,
  type Piece,
  total,
  withBudget,
} from "./model";
import { supportedThumbnail } from "../wardrobe/thumbnail";
import { PlatformError } from "../platform/server";

// Each row is a sellable variant, supplied by an authorized merchant, in USD cents.
export const variantSchema = productSchema
  .pick({
    name: true,
    url: true,
    merchant: true,
    checked: true,
    image: true,
    arrives: true,
    fitting: true,
  })
  .required({ url: true, merchant: true, checked: true })
  .extend({
    merchant: z.string().trim().min(1).max(100),
    kind: z.enum(kinds),
    currency: z.literal("USD"),
    inStock: z.boolean(),
    size: z.string().trim().min(1).max(36),
    occasions: z.array(z.string().max(65)).min(1),
    cents: z.number().int().positive().max(10000000),
    shipping: z.number().int().nonnegative().max(1000000),
    flat: z.boolean().optional(),
  });
export type Variant = z.infer<typeof variantSchema>;
const supportedCategories: Partial<
  Record<Variant["kind"], Product["fitting"]>
> = {
  Dress: "one-pieces",
  Top: "tops",
  Jacket: "tops",
  Trousers: "bottoms",
};
export function fresh(date: string, now = Date.now()) {
  const age = now - Date.parse(date);
  return age >= -60000 && age <= 24 * 60 * 60 * 1000;
}
export async function catalog(): Promise<Variant[]> {
  const url = process.env.OUTFIT_CATALOG_URL;
  if (!url) return [];
  if (!url.startsWith("https://"))
    throw new PlatformError(503, "The catalog is unavailable.");
  const res = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    cache: "no-store",
  });
  if (!res.ok)
    throw new PlatformError(
      503,
      "The store could not refresh its prices. Try again later.",
    );
  return z
    .array(variantSchema)
    .max(25000)
    .parse(await res.json());
}
const words = (value: string) =>
  value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((s) => s.length > 2);
export function eligible(row: Piece, d: Draft, v: Variant) {
  if (!v.inStock || v.kind !== row.kind || !fresh(v.checked)) return false;
  if (
    !d.inspiration &&
    !v.occasions.some(
      (o) => o === "*" || o.toLowerCase() === d.title.toLowerCase(),
    )
  )
    return false;
  if (
    d.date &&
    (!v.arrives ||
      v.arrives > d.date ||
      v.arrives < new Date().toISOString().slice(0, 10))
  )
    return false;
  if (d.flats && v.kind === "Shoes" && !v.flat) return false;
  const size = v.kind === "Shoes" ? d.shoeSize : d.size;
  return (
    v.size.toLowerCase() === "one size" ||
    Boolean(size && size.toLowerCase() === v.size.toLowerCase())
  );
}
export function ranked(row: Piece, d: Draft, feed: Variant[]): Product[] {
  const tokens = words(row.item.name);
  const score = (v: Variant) =>
    tokens.filter((word) => words(v.name).includes(word)).length;
  const seen = new Set<string>();
  return feed
    .filter((v) => eligible(row, d, v))
    .map((v) => ({ v, rank: score(v) }))
    .sort(
      (a, b) =>
        b.rank - a.rank ||
        a.v.cents + a.v.shipping - (b.v.cents + b.v.shipping),
    )
    .filter(({ v }) => !seen.has(v.url) && seen.add(v.url))
    .map(({ v }) => {
      const image =
        v.image &&
        supportedThumbnail(v.image, process.env.TRUSTED_GARMENT_IMAGE_HOSTS)
          ? v.image
          : undefined;
      const fitting = supportedCategories[v.kind];
      return productSchema.parse({
        ...v,
        image,
        fitting: image && fitting === v.fitting ? v.fitting : undefined,
        source: "Retailer",
      });
    });
}
export const delivered = (p: Product) =>
  (p.cents ?? Infinity) + (p.shipping ?? 0);
export function matched(row: Piece, pool: Product[]): Piece {
  if (row.owned) return { ...row, alternative: undefined };
  if (!pool.length)
    return {
      ...row,
      item: {
        name: row.item.name,
        source: "Estimate",
        cents: row.item.source === "Estimate" ? row.item.cents : null,
      },
      alternative: undefined,
    };
  const [item, ...rest] = pool;
  const alternative = rest
    .filter((p) => p.url !== item.url && delivered(p) < delivered(item))
    .sort((a, b) => delivered(a) - delivered(b))[0];
  return { kind: row.kind, owned: false, item, alternative };
}
export function tryable(p: Product) {
  return Boolean(
    p.fitting &&
      p.image &&
      supportedThumbnail(p.image, process.env.TRUSTED_GARMENT_IMAGE_HOSTS),
  );
}
export function passLooks(d: Draft, feed: Variant[]): Draft[] | null {
  // Never trust a price, URL, try-on category or image sent from the browser.
  const kinds = new Set(d.pieces.map((p) => p.kind));
  if (
    !kinds.has("Shoes") ||
    !(
      kinds.has("Dress") ||
      ((kinds.has("Top") || kinds.has("Jacket")) && kinds.has("Trousers"))
    )
  )
    return null;
  const pools = d.pieces.map((row) => (row.owned ? [] : ranked(row, d, feed)));
  const anchor = d.pieces.findIndex(
    (row, i) =>
      !row.owned &&
      pools[i].some((p) => p.url === row.item.url && tryable(p)) &&
      pools[i].filter(tryable).length >= 3,
  );
  if (anchor < 0) return null;
  const base: Draft = { ...d, pieces: [] };
  for (const [i, row] of d.pieces.entries()) {
    if (row.owned) {
      base.pieces.push({
        kind: row.kind,
        owned: true,
        item: {
          name: row.item.name,
          source: "Manual",
          cents: 0,
          tile: row.item.tile,
        },
      });
      continue;
    }
    const pick = pools[i].find(
      (p) =>
        p.url === row.item.url &&
        p.cents === row.item.cents &&
        p.shipping === row.item.shipping,
    );
    if (!pick) return null;
    base.pieces.push({ kind: row.kind, item: pick, owned: false });
  }
  if (!tryable(base.pieces[anchor].item) || (total(base).remaining ?? -1) < 0)
    return null;
  const looks = [base],
    names = new Set([base.pieces[anchor].item.name.toLowerCase()]),
    images = new Set([base.pieces[anchor].item.image]);
  for (const p of pools[anchor]) {
    if (names.has(p.name.toLowerCase()) || images.has(p.image) || !tryable(p))
      continue;
    const draft = withBudget({
      ...base,
      pieces: base.pieces.map((row, i) => {
        if (i === anchor) return { ...row, item: p };
        if (row.owned) return row;
        const other = pools[i].filter((v) => v.url !== row.item.url);
        return matched(row, other.length ? [...other, row.item] : [row.item]);
      }),
    });
    if ((total(draft).remaining ?? -1) < 0) continue;
    names.add(p.name.toLowerCase());
    images.add(p.image);
    looks.push(draft);
    if (looks.length === 3) return looks;
  }
  return null;
}

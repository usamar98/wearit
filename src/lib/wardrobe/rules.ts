import { z } from "zod";

export const uuid = z.string().uuid();
export const category = z.enum(["auto", "tops", "bottoms", "one-pieces"]);
export const startSchema = z
  .object({
    id: uuid,
    portraitId: uuid,
    garmentId: uuid.optional(),
    offerId: uuid.optional(),
    category,
    consent: z.literal(true),
  })
  .refine(
    (value) => Boolean(value.garmentId) !== Boolean(value.offerId),
    "Choose one garment source.",
  );

export const offerSchema = z.object({
  title: z.string().min(1),
  merchant: z.string().nullable().optional(),
  url: z.string().nullable().optional(),
  image: z.string().nullable().optional(),
  priceCents: z.number().int().nonnegative().nullable().optional(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .nullable()
    .optional(),
  category: z.string().optional(),
});
export type Product = z.infer<typeof offerSchema>;
export type Look = {
  name: string;
  resultId: string | null;
  products: Product[];
};

export function priceSummary(products: Product[]) {
  if (
    !products.length ||
    products.some(
      (product) =>
        product.priceCents == null ||
        !product.currency ||
        product.currency !== products[0].currency,
    )
  )
    return null;
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency: products[0].currency!,
  }).format(
    products.reduce((sum, product) => sum + product.priceCents!, 0) / 100,
  );
}

export function safeLink(value?: string | null) {
  if (!value || value.length > 8192) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !url.hostname.includes(".") ||
      /(^|\.)(localhost|local|internal|test|invalid|example)$/.test(
        url.hostname,
      ) ||
      /^\d+[.\d]*$/.test(url.hostname) ||
      url.hostname.startsWith("[")
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}

export function imageMagic(bytes: Uint8Array) {
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpeg";
  if (
    bytes.length >= 8 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)
  )
    return "png";
  if (
    Buffer.from(bytes.subarray(0, 4)).toString() === "RIFF" &&
    Buffer.from(bytes.subarray(8, 12)).toString() === "WEBP"
  )
    return "webp";
  return null;
}

export function decodeResult(output: unknown) {
  if (typeof output !== "string" || output.length > 10_000_000) return null;
  const prefix = "data:image/jpeg;base64,";
  const encoded = output.startsWith(prefix)
    ? output.slice(prefix.length)
    : output;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return null;
  const bytes = Buffer.from(encoded, "base64");
  return imageMagic(bytes) === "jpeg" ? bytes : null;
}

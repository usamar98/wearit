import {
  categoryOf,
  markets,
  type Market,
  type Mode,
  type Offer,
  type Provider,
} from "./types";

type Row = Record<string, unknown>;
export function row(value: unknown): Row {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
}
export function rows(value: unknown): Row[] {
  return Array.isArray(value) ? value.map(row) : [];
}
const str = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const num = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
const cents = (value: unknown) => {
  const n = num(value);
  return n === null || n > 1e8 ? null : Math.round(n * 100);
};
export function safeUrl(value: unknown) {
  try {
    const url = new URL(String(value));
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.hostname.includes(".") &&
      !/^\d|:/.test(url.hostname) &&
      !/\.(local|internal|localhost)$/i.test(url.hostname)
    )
      return url.href;
  } catch {}
  return null;
}
function currency(code: unknown, display: unknown, market: Market) {
  if (typeof code === "string" && /^[A-Z]{3}$/.test(code)) return code;
  const value = String(code ?? "") + " " + String(display ?? "");
  if (/£/.test(value)) return "GBP";
  if (/€/.test(value)) return "EUR";
  if (/(US\$|USD)/.test(value)) return "USD";
  if (/(CA?\$|CAD)/.test(value)) return "CAD";
  if (/(AU?\$|AUD)/.test(value)) return "AUD";
  if (/\$/.test(value) && market !== "GB") return markets[market].currency;
  return null;
}
export function normalize(
  source: Provider,
  mode: Mode,
  data: unknown,
  market: Market,
  exact = false,
  base?: Offer,
) {
  const root = row(data);
  const product = row(root.product_results);
  const nested = rows(root.items).flatMap((v) =>
    Array.isArray(v.items) ? rows(v.items) : [v],
  );
  const list =
    source === "dataforseo"
      ? nested
      : mode === "compare"
        ? rows(product.stores)
        : mode === "image"
          ? rows(exact ? root.exact_matches : root.visual_matches)
          : rows(root.shopping_results);
  const found: Offer[] = [];
  const seen = new Set<string>();
  const checkedAt = new Date().toISOString();
  for (const r of list) {
    const price = row(r.price),
      delivery = row(r.delivery_info),
      shipping = row(delivery.delivery_price);
    if (r.is_malicious === true) continue;
    const title = str(r.title) ?? str(r.alt) ?? base?.title;
    const url =
      safeUrl(r.url) ??
      safeUrl(r.link) ??
      safeUrl(r.shopping_url) ??
      safeUrl(r.product_link);
    if (!title || r.price_multiplier || price.is_price_range) continue;
    const domain =
      typeof r.domain === "string" && /^[a-z\d.-]+$/i.test(r.domain)
        ? r.domain
        : null;
    const merchant =
      str(r.seller_name) ??
      str(r.seller) ??
      str(r.shop_name) ??
      str(r.source) ??
      str(r.name) ??
      str(r.website_name) ??
      domain ??
      (url ? new URL(url).hostname : null);
    if (!merchant) continue;
    const cur = currency(r.currency ?? price.currency, r.price, market);
    const amount = cents(
      r.extracted_price ??
        r.base_price ??
        price.current ??
        price.extracted_value ??
        r.price,
    );
    if (mode !== "image" && (amount === null || !cur)) continue;
    const message =
      str(delivery.delivery_message) ??
      str(r.delivery) ??
      str(r.details) ??
      str(r.shipping);
    const freight =
      cents(
        r.shipping_price ??
          r.shipping_extracted ??
          (shipping.currency === cur && !shipping.is_price_range
            ? shipping.current
            : null),
      ) ?? (/^free (delivery|shipping)\b/i.test(message ?? "") ? 0 : null);
    const total =
      cents(r.extracted_total ?? r.total_price) ??
      (freight !== null && amount !== null ? freight + amount : null);
    const ids = Object.fromEntries(
      ["product_id", "gid", "data_docid"]
        .filter((k) => typeof r[k] === "string")
        .map((k) => [k, r[k]]),
    );
    const compare =
      source === "serpapi"
        ? str(r.immersive_product_page_token)
          ? { page_token: String(r.immersive_product_page_token) }
          : null
        : Object.keys(ids).length
          ? ids
          : null;
    if (!url && !(mode === "text" && compare)) continue;
    const canonical = url ? new URL(url) : null;
    if (canonical)
      for (const key of [...canonical.searchParams.keys()])
        if (/^(utm_|srsltid$|gclid$)/.test(key))
          canonical.searchParams.delete(key);
    const variant: Record<string, unknown> = {};
    for (const key of [
      "size",
      "color",
      "colour",
      "sku",
      "gtin",
      "mpn",
      "variant_id",
      "variant",
      "product_variant",
      "selected_variants",
      "variant_attributes",
      "size_system",
      "size_type",
    ]) {
      const value = r[key];
      if (value !== null && value !== undefined && value !== "")
        variant[key] = value;
    }
    const signature = [
      merchant.toLowerCase(),
      canonical?.href ?? JSON.stringify(compare),
      cur,
      amount,
      title,
      JSON.stringify(variant),
    ].join("|");
    if (seen.has(signature)) continue;
    seen.add(signature);
    const img =
      (Array.isArray(r.product_images) ? r.product_images[0] : null) ??
      r.thumbnail ??
      r.image ??
      r.image_url ??
      row(rows(r.images)[0]).image_url;
    found.push({
      id: "",
      url,
      title,
      merchant,
      image: safeUrl(img) ?? base?.image ?? null,
      priceCents: amount,
      oldCents: cents(
        r.old_price ??
          r.extracted_old_price ??
          r.extracted_original_price ??
          price.regular,
      ),
      currency: cur,
      delivery: message,
      shippingCents: freight,
      totalCents: total,
      rating: num(
        row(r.product_rating).value ?? row(r.rating).value ?? r.rating,
      ),
      brand: str(r.brand ?? product.brand),
      condition:
        str(r.condition) ??
        (typeof r.second_hand_condition === "string"
          ? r.second_hand_condition
          : null),
      category:
        categoryOf(title) === "unknown" && base
          ? base.category
          : categoryOf(title),
      source,
      ...(Object.keys(variant).length ? { variant } : {}),
      checkedAt,
      match: exact || mode === "compare" ? "exact" : "similar",
      compare: mode === "text" ? compare : null,
      market,
    });
  }
  return found.slice(0, 40);
}

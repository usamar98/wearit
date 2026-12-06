export const markets = {
  US: { name: "United States", currency: "USD", location: 2840 },
  GB: { name: "United Kingdom", currency: "GBP", location: 2826 },
  CA: { name: "Canada", currency: "CAD", location: 2124 },
  AU: { name: "Australia", currency: "AUD", location: 2036 },
} as const;
export type Market = keyof typeof markets;
export function queryLimit(query: string, market: Market): number | null {
  const result = query.match(
    /\b(under|below|up to|at most|maximum of)\s*((?:US|CA|A)\$|USD|CAD|AUD|GBP|[$£€])?\s*(\d[\d,]*(?:\.\d{1,2})?)(?=$|[\s,.!?])/i,
  );
  if (!result) return null;
  const currency = markets[market].currency;
  const unit = result[2]?.toUpperCase();
  const units: Record<string, string> = {
    "£": "GBP",
    "€": "EUR",
    US$: "USD",
    CA$: "CAD",
    A$: "AUD",
  };
  if (
    unit &&
    (unit === "$" ? currency === "GBP" : (units[unit] ?? unit) !== currency)
  )
    return null;
  const value = Number(result[3].replaceAll(",", ""));
  if (!Number.isFinite(value) || value <= 0) return null;
  return (
    Math.max(
      0,
      Math.round(value * 100) - (/^(under|below)$/i.test(result[1]) ? 1 : 0),
    ) / 100
  );
}
export type Category =
  | "tops"
  | "bottoms"
  | "one-pieces"
  | "shoes"
  | "bags"
  | "accessories"
  | "unknown";
export type Provider = "dataforseo" | "serpapi";
export type Mode = "text" | "image" | "compare";
export type CompareRef = {
  product_id?: string;
  gid?: string;
  data_docid?: string;
  page_token?: string;
};
export interface Offer {
  id: string;
  title: string;
  merchant: string;
  url: string | null;
  image: string | null;
  priceCents: number | null;
  currency: string | null;
  oldCents: number | null;
  shippingCents: number | null;
  totalCents: number | null;
  delivery: string | null;
  rating: number | null;
  brand: string | null;
  condition: string | null;
  variant?: Record<string, unknown>;
  category: Category;
  source: Provider;
  checkedAt: string;
  match: "similar" | "exact";
  compare: CompareRef | null;
  market: Market;
}
export type SearchResult = {
  id: string;
  status: "pending" | "done";
  offers: Offer[];
  label: string;
};
export type Plan = {
  name: string;
  pieces: { category: Category; query: string; label: string }[];
};
export const occasions = [
  "Christmas Party",
  "New Year's Eve",
  "Christmas Dinner",
  "Office Holiday Party",
  "Winter Wedding",
  "Date Night",
  "Birthday",
  "Vacation",
  "Casual",
  "Formal",
  "Gym",
  "Everyday Fashion",
];
export function money(cents: number | null, currency: string | null) {
  if (cents === null || !currency) return "Price unavailable";
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(
    cents / 100,
  );
}
export function cost(offer: Offer) {
  return offer.totalCents ?? offer.priceCents;
}
export function sortOffers(offers: Offer[], order: string) {
  if (order === "relevance") return [...offers];
  return [...offers].sort((a, b) => {
    const x = cost(a),
      y = cost(b);
    if (x === null) return y === null ? 0 : 1;
    if (y === null) return -1;
    return (
      (a.currency ?? "").localeCompare(b.currency ?? "") ||
      (order === "asc" ? x - y : y - x)
    );
  });
}
export function categoryOf(title: string): Category {
  const classes: [Category, RegExp][] = [
    [
      "shoes",
      /\b(boot(s|ies)?|shoes?|heels?|loafers?|sneakers?|trainers?|pumps?|sandals?|flats?)\b/i,
    ],
    ["bags", /\b(bags?|handbags?|clutch(es)?|totes?|purses?|backpacks?)\b/i],
    [
      "accessories",
      /\b(belts?|earrings?|rings?|bracelets?|necklaces?|scarves|scarf|hats?|watches|sunglasses|tights|socks?)\b/i,
    ],
    ["one-pieces", /\b(dress(es)?|jumpsuits?|gowns?|rompers?)\b/i],
    [
      "bottoms",
      /\b(trousers?|pants|jeans|skirts?|shorts|leggings|joggers?)\b/i,
    ],
    [
      "tops",
      /\b(shirts?|shirts?leeve|blouses?|coats?|jackets?|pullovers?|sweaters?|jumpers?|cardigans?|blazers?|tops?|knitwear|hoodies?|tees?|vests?|camisoles?)\b/i,
    ],
  ];
  return classes.find(([, pattern]) => pattern.test(title))?.[0] ?? "unknown";
}
export function tryable(p: Offer) {
  return Boolean(
    p.image && ["tops", "bottoms", "one-pieces"].includes(p.category),
  );
}

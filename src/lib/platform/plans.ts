export const plans = [
  {
    id: "free",
    name: "Free",
    price: 0,
    term: "forever",
    search: 3,
    tryon: 0,
    description: "Explore shopping search and save your first three looks.",
  },
  {
    id: "basic",
    name: "Basic",
    price: 9,
    term: "month",
    search: 20,
    tryon: 10,
    description: "Monthly styling, outfit building, and virtual fittings.",
  },
  {
    id: "style_pass",
    name: "Style Pass",
    price: 29,
    term: "one-time",
    search: 60,
    tryon: 40,
    description: "A one-time bundle for a new season or a special occasion.",
  },
  {
    id: "premium",
    name: "Premium",
    price: 29,
    term: "month",
    search: 100,
    tryon: 60,
    description: "More fittings and shopping searches every month.",
  },
  {
    id: "annual",
    name: "Annual",
    price: 79,
    term: "year",
    search: 20,
    tryon: 10,
    description: "A year of Basic, with a fresh allowance each month.",
  },
] as const;
export type PlanId = (typeof plans)[number]["id"];
export type Purchase = {
  id: string;
  name: string;
  price: number;
  search: number;
  tryon: number;
  term: string;
  priceId: string;
  recurring: boolean;
};
const envKeys: Record<string, string> = {
  basic: "STRIPE_BASIC_PRICE_ID",
  style_pass: "STRIPE_STYLE_PASS_PRICE_ID",
  premium: "STRIPE_PREMIUM_PRICE_ID",
  annual: "STRIPE_ANNUAL_PRICE_ID",
};
export function purchases(): Purchase[] {
  const enabled: Purchase[] = plans
    .filter((plan) => plan.id !== "free" && process.env[envKeys[plan.id]])
    .map((plan) => ({
      ...plan,
      priceId: process.env[envKeys[plan.id]]!,
      recurring: plan.term === "month" || plan.term === "year",
    }));
  for (const [size, price] of [
    ["SMALL", 9],
    ["MEDIUM", 19],
    ["LARGE", 39],
  ] as const) {
    const priceId = process.env[`STRIPE_CREDIT_PACK_${size}_PRICE_ID`];
    const tryon = Number(process.env[`CREDIT_PACK_${size}_TRYONS`]);
    if (priceId && Number.isSafeInteger(tryon) && tryon > 0)
      enabled.push({
        id: `pack_${size.toLowerCase()}`,
        name: `${tryon} extra fittings`,
        price,
        search: 0,
        tryon,
        term: "one-time",
        priceId,
        recurring: false,
      });
  }
  return enabled;
}

// Historical add-on prices remain available to the webhook for payments already in flight.
export function membershipPurchases(): Purchase[] {
  return purchases().filter(purchase => !purchase.id.startsWith("pack_"));
}

import {brandBillingLive} from "./billing-mode";
export const brandPlanIds = ["starter", "pro", "max"] as const;
export type BrandPlan = (typeof brandPlanIds)[number];

const defaults = {
  starter: {
    name: "Brand Starter",
    cents: 19900,
    generation: 150,
    research: 100,
    workspaceLimit: 1,
  },
  pro: {
    name: "Brand Pro",
    cents: 29900,
    generation: 350,
    research: 500,
    workspaceLimit: 3,
  },
  max: {
    name: "Brand Max",
    cents: 49900,
    generation: 800,
    research: 1500,
    workspaceLimit: 10,
  },
};
export function isBrandPlan(value: unknown): value is BrandPlan {
  return brandPlanIds.some((plan) => plan === value);
}
function value(key: string, fallback: number, max = 10000000) {
  const raw = process.env[key];
  if (raw === undefined || raw === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0 || parsed > max)
    throw new Error("Invalid founding package setting: " + key);
  return parsed;
}
export function brandPlan(id: BrandPlan) {
  const base = defaults[id],
    prefix = "BRAND_" + id.toUpperCase() + "_";
  return {
    id,
    name: base.name,
    cents: value(prefix + "PRICE_CENTS", base.cents),
    generation: value(prefix + "GENERATION_CREDITS", base.generation),
    research: value(prefix + "RESEARCH_CREDITS", base.research),
    workspaceLimit: value(prefix + "WORKSPACES", base.workspaceLimit, 100),
    priceId: process.env[(brandBillingLive()?"STRIPE_BRAND_LIVE_":"STRIPE_BRAND_") + id.toUpperCase() + "_PRICE_ID"],
  };
}
export function brandPlans() {
  return brandPlanIds.map(brandPlan);
}

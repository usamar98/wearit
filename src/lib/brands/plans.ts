import { isStudioOffer, studioOffer, type StudioOffer } from "./studio-plans";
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

export const businessOfferIds = ["lifetime", "monthly", "yearly"] as const;
export type BusinessOfferId = (typeof businessOfferIds)[number];

// Midnight on December 17 in Asia/Karachi, shared by public pricing and Checkout.
export const businessCutoverMs = Date.parse("2026-12-17T00:00:00+05:00");

export function businessOfferSecondsLeft(now = Date.now()) {
  return Math.max(0, Math.ceil((businessCutoverMs - now) / 1000));
}

const businessOffers = {
  lifetime: { name: "Lifetime access", cents: 9900, interval: null },
  monthly: { name: "Business monthly", cents: 9900, interval: "month" },
  yearly: { name: "Business yearly", cents: 99000, interval: "year" },
} as const;

export function isBusinessOfferId(value: unknown): value is BusinessOfferId {
  return businessOfferIds.some((id) => id === value);
}

export function businessOfferOpen(id: BusinessOfferId, now = Date.now()) {
  return id === "lifetime" ? now < businessCutoverMs : now >= businessCutoverMs;
}

export function businessOffer(id: BusinessOfferId | StudioOffer, live = brandBillingLive()) {
  const envKey = `STRIPE_BRAND_${live ? "LIVE_" : ""}${id.toUpperCase()}_PRICE_ID`;
  if (isStudioOffer(id)) {
    const offer = studioOffer(id);
    const {workspaceLimit, generation, research} = defaults[offer.tier];
    return {...offer, workspaceLimit, generation, research, priceId: process.env[envKey]};
  }
  return {
    ...businessOffers[id],
    period: id,
    id,
    tier: "pro" as const,
    workspaceLimit: 1,
    generation: 150,
    research: 100,
    priceId: process.env[envKey],
  };
}

import type { BrandPlan } from "./plans";

export const studioPlans = [
  {
    id: "starter",
    name: "Starter",
    monthly: 19,
    features: ["AI fashion photography", "Short product videos", "1 workspace"],
  },
  {
    id: "pro",
    name: "Pro",
    monthly: 49,
    features: [
      "Everything in Starter",
      "Premium video models",
      "Creator ads and subtitles",
      "3 workspaces",
    ],
  },
  {
    id: "max",
    name: "Max",
    monthly: 99,
    features: [
      "Everything in Pro",
      "Higher monthly generation allowance",
      "10 workspaces",
    ],
  },
] as const;

export type StudioPeriod = "monthly" | "yearly";
export type StudioOffer = `${BrandPlan}_${StudioPeriod}`;

// The original Business subscription also used the Pro generation tier,
// but covered only one workspace and renews at the original price.
export function studioMembershipTier(purchase?: {
  plan: BrandPlan;
  workspace_limit: number;
}): BrandPlan | null {
  if (!purchase || (purchase.plan === "pro" && purchase.workspace_limit === 1))
    return null;
  return purchase.plan;
}

export const studioOfferIds = studioPlans.flatMap(
  ({ id }) => [`${id}_monthly`, `${id}_yearly`] as const,
);
export function isStudioOffer(id: unknown): id is StudioOffer {
  return studioOfferIds.some((key) => key === id);
}

export function studioOffer(id: StudioOffer) {
  const plan = studioPlans.find((item) => id.startsWith(item.id + "_"))!;
  const annual = id.endsWith("_yearly");
  return {
    id,
    tier: plan.id,
    name: plan.name,
    period: annual ? ("yearly" as const) : ("monthly" as const),
    interval: annual ? ("year" as const) : ("month" as const),
    cents: plan.monthly * (annual ? 10 : 1) * 100,
  };
}

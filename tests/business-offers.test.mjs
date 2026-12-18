import assert from "node:assert/strict";
import test from "node:test";
import { businessCutoverMs, businessOffer, businessOfferIds, businessOfferOpen, businessOfferSecondsLeft } from "../src/lib/brands/plans.ts";
import { studioOfferIds, isStudioOffer, studioMembershipTier } from "../src/lib/brands/studio-plans.ts";
import { provisionBusinessPrices } from "../scripts/provision-brand-prices.mjs";

test("original Business subscriptions never identify the new Pro card as the current plan", () => {
  assert.equal(studioMembershipTier({plan: "pro", workspace_limit: 1}), null);
  assert.equal(studioMembershipTier(), null);
  for (const id of studioOfferIds) {
    const offer = businessOffer(id);
    assert.equal(studioMembershipTier({plan: offer.tier, workspace_limit: offer.workspaceLimit}), offer.tier);
  }
});

test("business checkout switches at midnight December 17 in Pakistan", () => {
  assert.equal(new Date(businessCutoverMs).toISOString(), "2026-12-16T19:00:00.000Z");
  for (const time of [businessCutoverMs - 1, businessCutoverMs, businessCutoverMs + 1]) {
    const available = businessOfferIds.filter((id) => businessOfferOpen(id, time));
    assert.deepEqual(available, time < businessCutoverMs ? ["lifetime"] : ["monthly", "yearly"]);
    assert.equal(businessOfferSecondsLeft(time), time < businessCutoverMs ? 1 : 0);
  }
  assert.deepEqual(businessOfferIds.map((id) => {
    const offer = businessOffer(id);
    return [offer.cents, offer.interval];
  }), [[9900, null], [9900, "month"], [99000, "year"]]);
});

test("provisioning reuses the same six Stripe prices on a second run", async (t) => {
  const products = new Map(), prices = new Map();
  const stripe = {
    products: {
      retrieve: async (id) => {
        if (products.has(id)) return products.get(id);
        throw Object.assign(new Error("Missing product"), { code: "resource_missing" });
      },
      create: async (params) => products.set(params.id, { ...params, active: true }),
    },
    prices: {
      list: async ({ lookup_keys: [key] }) => ({ data: prices.has(key) ? [prices.get(key)] : [] }),
      create: async (params) => {
        const price = {
          ...params, id: `price_${prices.size + 1}`, livemode: false, active: true, billing_scheme: "per_unit",
          recurring: params.recurring ? { ...params.recurring, interval_count: 1, usage_type: "licensed" } : null,
        };
        prices.set(params.lookup_key, price);
        return price;
      },
    },
  };
  const keys = studioOfferIds.map((id) => `STRIPE_BRAND_${id.toUpperCase()}_PRICE_ID`);
  const previous = keys.map((key) => process.env[key]);
  keys.forEach((key) => delete process.env[key]);
  t.after(() => keys.forEach((key, i) => {
    if (previous[i] === undefined) delete process.env[key];
    else process.env[key] = previous[i];
  }));
  const first = await provisionBusinessPrices(stripe, false);
  assert.deepEqual(first, Object.fromEntries(keys.map((key, i) => [key, `price_${i + 1}`])));
  assert.deepEqual(await provisionBusinessPrices(stripe, false), first);
  assert.equal(products.size, 3);
  assert.equal(prices.size, 6);
  assert.deepEqual(Array.from(prices.values(), p=>[p.unit_amount,p.recurring.interval]), [
    [1900,"month"],[19000,"year"],[4900,"month"],[49000,"year"],[9900,"month"],[99000,"year"]
  ]);
  for (const retired of businessOfferIds) assert.equal(isStudioOffer(retired),false);
  prices.values().next().value.unit_amount = 1;
  await assert.rejects(provisionBusinessPrices(stripe, false), /does not match/);
});

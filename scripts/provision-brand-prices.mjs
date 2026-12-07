import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import Stripe from "stripe";
import { businessOffer, businessOfferIds } from "../src/lib/brands/plans.ts";

const catalog = "wearbrief-business-2026-12";

async function ensureProduct(stripe, id, name) {
  try {
    const product = await stripe.products.retrieve(id);
    if (product.deleted || !product.active || product.metadata?.catalog !== catalog)
      throw new Error(`Review Stripe product ${id} before using this catalog.`);
  } catch (error) {
    if (error.code !== "resource_missing") throw error;
    await stripe.products.create(
      { id, name, metadata: { catalog } },
      { idempotencyKey: `${catalog}:product:${id}` },
    );
  }
}

export async function provisionBusinessPrices(stripe, live) {
  const settings = {};
  for (const id of businessOfferIds) {
    const offer = businessOffer(id, live);
    const lookup = `${catalog}-${id}`;
    let price;
    if (offer.priceId) {
      price = await stripe.prices.retrieve(offer.priceId);
    } else {
      const result = await stripe.prices.list({ lookup_keys: [lookup], limit: 1 });
      price = result.data[0];
      if (!price) {
        const product = offer.interval ? "wearbrief_business_membership_2026" : "wearbrief_business_lifetime_2026";
        await ensureProduct(stripe, product, offer.interval ? "WearBrief Business Membership" : "WearBrief Business Lifetime");
        price = await stripe.prices.create({
          product, currency: "usd", unit_amount: offer.cents, lookup_key: lookup,
          ...(offer.interval ? { recurring: { interval: offer.interval } } : {}),
          metadata: { catalog, offer: id },
        }, { idempotencyKey: `${catalog}:price:${id}` });
      }
    }
    if (!price.active || price.livemode !== live || price.billing_scheme !== "per_unit" ||
        price.currency !== "usd" || price.unit_amount !== offer.cents ||
        (price.recurring?.interval ?? null) !== offer.interval ||
        (price.recurring && (price.recurring.interval_count !== 1 || price.recurring.usage_type !== "licensed")))
      throw new Error(`The ${id} Stripe price does not match the advertised offer.`);
    settings[`STRIPE_BRAND_${live ? "LIVE_" : ""}${id.toUpperCase()}_PRICE_ID`] = price.id;
  }
  return settings;
}

async function main() {
  const [mode, ...extra] = process.argv.slice(2);
  if (!["--test", "--live"].includes(mode) || extra.length)
    throw new Error("Choose --test or --live to provision the business prices in that Stripe environment.");
  const live = mode === "--live";
  const key = live ? process.env.STRIPE_BRANDS_LIVE_SECRET_KEY : process.env.STRIPE_BRANDS_SECRET_KEY || process.env.STRIPE_SECRET_KEY;
  if (!(live ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/).test(key ?? ""))
    throw new Error(`Configure the matching ${live ? "STRIPE_BRANDS_LIVE_SECRET_KEY" : "STRIPE_BRANDS_SECRET_KEY"} before running this command.`);
  const settings = await provisionBusinessPrices(new Stripe(key, { maxNetworkRetries: 2 }), live);
  for (const [name, value] of Object.entries(settings)) console.log(`${name}=${value}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.type === "StripeAuthenticationError"
      ? "Stripe authentication failed. Check the business key for the selected environment."
      : error.message);
    process.exitCode = 1;
  });
}

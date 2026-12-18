import test from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import {
  brandCheckout,
  brandStripe,
  brandTestCheckoutAllowed,
  applyBrandBillingEvent,
  validateBrandPayment,
} from "../src/lib/brands/billing.ts";
import { POST } from "../src/app/api/brands/billing/webhook/route.ts";
import { brandPlan } from "../src/lib/brands/plans.ts";
import {brandBillingLive,brandCheckoutAvailability} from "../src/lib/brands/billing-mode.ts";

const order = {
  id: "3bd4bdf0-6ea5-48fd-8105-431150ea69ec",
  price_id: "price_starter",
  list_cents: 19900,
  session_id: "cs_test_1",
};
const line = {
  quantity: 1,
  price: {
    id: order.price_id,
    type: "one_time",
    livemode: false,
    currency: "usd",
    unit_amount: 19900,
  },
  amount_subtotal: 19900,
  amount_discount: 1990,
  amount_tax: 0,
  amount_total: 17910,
};
const items = { data: [line], has_more: false };
const session = {
  id: order.session_id,
  client_reference_id: order.id,
  livemode: false,
  metadata: { app: "wearit_brands", order_id: order.id },
  mode: "payment",
  payment_status: "paid",
  currency: "usd",
  amount_total: 17910,
  amount_subtotal: 19900,
  total_details: { amount_discount: 1990 },
  payment_intent: "pi_test_1",
  customer: "cus_test_1",
};
test("live checkout requires deliberate production configuration and a matching order, session and price",()=>{
 const opts={BRAND_STRIPE_LIVE_ENABLED:"true",VERCEL_ENV:"preview"};
 assert.equal(brandBillingLive(opts),false);
 const active={...opts,VERCEL_ENV:"production",STRIPE_BRANDS_LIVE_SECRET_KEY:"sk_live_fixture",STRIPE_BRANDS_LIVE_WEBHOOK_SECRET:"fixture"};
 assert.equal(brandCheckoutAvailability("owner",active).allowed,true);
 assert.equal(brandCheckoutAvailability("owner",{...active,STRIPE_BRANDS_LIVE_SECRET_KEY:"sk_test_fixture"}).allowed,false);
 assert.equal(validateBrandPayment({...order,live_mode:true},{...session,livemode:true},{...items,data:[{...line,price:{...line.price,livemode:true}}]}),true);
 assert.equal(validateBrandPayment({...order,live_mode:true},session,items),false);
});
test("only a completed Stripe tax calculation can increase the verified total",()=>{
 const taxed={...session,amount_total:18910,automatic_tax:{enabled:true,status:"complete"},total_details:{amount_discount:1990,amount_tax:1000}};
 const lines={data:[{...line,amount_tax:1000,amount_total:18910,price:{...line.price,tax_behavior:"exclusive"}}],has_more:false};
 assert.equal(validateBrandPayment(order,taxed,lines),true);
 assert.equal(validateBrandPayment(order,{...taxed,automatic_tax:{enabled:true,status:"requires_location_inputs"}},lines),false);
 assert.equal(validateBrandPayment(order,{...taxed,amount_total:19910},lines),false);
 const included={...taxed,amount_total:17910};
 const includedLine={...line,amount_tax:1000,price:{...line.price,tax_behavior:"inclusive"}};
 assert.equal(validateBrandPayment(order,included,{data:[includedLine],has_more:false}),true);
 const inherited={...includedLine,price:{...line.price,tax_behavior:"unspecified"}};
 assert.equal(validateBrandPayment(order,included,{data:[inherited],has_more:false}),true);
 assert.equal(validateBrandPayment(order,included,{data:[{...inherited,amount_tax:999}],has_more:false}),false);
 assert.equal(validateBrandPayment(order,included,{data:[{...inherited,amount_discount:0}],has_more:false}),false);
});
function event(type, object) {
  return {
    id: "evt_" + type,
    type,
    created: 1700000000,
    livemode: false,
    data: { object },
  };
}
test("any hosted environment requires an explicit billing QA account", () => {
  assert.equal(
    brandTestCheckoutAllowed("alice", { NODE_ENV: "development" }),
    true,
  );
  for (const env of [
    { VERCEL_ENV: "preview" },
    { VERCEL: "1" },
    { NODE_ENV: "production" },
    { WEARIT_DEPLOYMENT_ENV: "production" },
  ]) {
    assert.equal(brandTestCheckoutAllowed("alice", env), false);
    assert.equal(
      brandTestCheckoutAllowed("alice", {
        ...env,
        BRAND_CHECKOUT_TEST_USER_IDS: "bob, alice",
      }),
      true,
    );
    assert.equal(
      brandTestCheckoutAllowed("malice", {
        ...env,
        BRAND_CHECKOUT_TEST_USER_IDS: "alice",
      }),
      false,
    );
  }
});
test("founding packages use tested server prices and configurable allowances", () => {
  assert.deepEqual(
    ["starter", "pro", "max"].map((id) => {
      const p = brandPlan(id);
      return [p.cents, p.generation, p.research, p.workspaceLimit];
    }),
    [
      [19900, 150, 100, 1],
      [29900, 350, 500, 3],
      [49900, 800, 1500, 10],
    ],
  );
  process.env.BRAND_PRO_RESEARCH_CREDITS = "520";
  try {
    assert.equal(brandPlan("pro").research, 520);
  } finally {
    delete process.env.BRAND_PRO_RESEARCH_CREDITS;
  }
});
test("business checkout accepts genuine Stripe discounts and rejects substituted lines, amounts, mode and currency", () => {
  assert.equal(validateBrandPayment(order, session, items), true);
  for (const changes of [
    { amount_total: 1 },
    { amount_total: 0 },
    { livemode: true },
    { payment_status: "unpaid" },
    { mode: "subscription" },
    { currency: "eur" },
    { amount_subtotal: 1 },
    { client_reference_id: "other" },
  ])
    assert.equal(
      validateBrandPayment(order, { ...session, ...changes }, items),
      false,
    );
  for (const changes of [
    { quantity: 2 },
    { price: { ...line.price, id: "price_consumer" } },
    { price: { ...line.price, unit_amount: 10 } },
    { amount_total: 1 },
  ])
    assert.equal(
      validateBrandPayment(order, session, {
        ...items,
        data: [{ ...line, ...changes }],
      }),
      false,
    );
  assert.equal(
    validateBrandPayment(order, session, {
      data: [line, line],
      has_more: false,
    }),
    false,
  );
  process.env.STRIPE_BRANDS_SECRET_KEY = "sk_live_fixture";
  try {
    assert.throws(brandStripe, /test configuration/);
  } finally {
    delete process.env.STRIPE_BRANDS_SECRET_KEY;
  }
});
test("signed test webhooks reject tampering and live events", async () => {
  process.env.STRIPE_BRANDS_SECRET_KEY = "sk_test_fixture";
  process.env.STRIPE_BRANDS_WEBHOOK_SECRET = "whsec_fixture";
  const stripe = new Stripe(process.env.STRIPE_BRANDS_SECRET_KEY);
  const make = (live = false) => {
    const body = JSON.stringify({
        ...event("customer.created", {}),
        livemode: live,
      }),
      signature = stripe.webhooks.generateTestHeaderString({
        payload: body,
        secret: process.env.STRIPE_BRANDS_WEBHOOK_SECRET,
      });
    return { body, signature };
  };
  const req = ({ body, signature }) =>
    new Request("http://localhost/api/brands/billing/webhook", {
      method: "POST",
      body,
      headers: { "stripe-signature": signature },
    });
  const safe = make();
  assert.equal((await POST(req(safe))).status, 200);
  assert.equal(
    (await POST(req({ ...safe, body: safe.body + " " }))).status,
    400,
  );
  assert.equal((await POST(req(make(true)))).status, 400);
});
test("creating Checkout verifies the immutable order price, stamps both Stripe records and safely reuses a session", async (t) => {
  const opened = Date.parse("2026-12-16T18:59:55Z");
  t.mock.method(Date, "now", () => opened);
  const user = {
      id: "9ce03542-cf2b-4fe6-af20-61b935194a6e",
      email: "fixture@example.test",
    },
    wid = "c74ab120-c85b-4f74-bca0-f7d1ab154629";
  process.env.STRIPE_BRANDS_SECRET_KEY = "sk_test_fixture";
  process.env.STRIPE_BRAND_LIFETIME_PRICE_ID = "price_lifetime";
  process.env.BRAND_CHECKOUT_TEST_USER_IDS = user.id;
  process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SECRET_KEY = "fixture";
  const stored = {
    ...order,
    offer: "lifetime",
    plan: "pro",
    list_cents: 9900,
    price_id: "price_lifetime",
    owner_id: user.id,
    workspace_id: wid,
    session_id: null,
    created_at: new Date(opened).toISOString(),
  };
  const validPrice = {
    ...line.price,
    id: stored.price_id,
    unit_amount: 9900,
    active: true,
    billing_scheme: "per_unit",
  };
  let fetchedPrice = { ...validPrice, unit_amount: 1 };
  let claims = 0;
  const probe = brandStripe(),
    created = [];
  t.mock.method(
    Object.getPrototypeOf(probe.prices),
    "retrieve",
    async () => fetchedPrice,
  );
  t.mock.method(
    Object.getPrototypeOf(probe.checkout.sessions),
    "create",
    async (params, options) => {
      created.push({ params, options });
      return {
        id: order.session_id,
        url: "https://checkout.stripe.com/c/test-fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        livemode: false,
      };
    },
  );
  t.mock.method(globalThis, "fetch", async (request, init) => {
    const url = new URL(request.url ?? request);
    assert.equal(url.hostname, "127.0.0.1");
    if (url.pathname.endsWith("/brand_members"))
      return Response.json({
        role: "owner",
        brand_workspaces: { owner_id: user.id },
      });
    if (url.pathname.endsWith("/brand_checkout_orders") && url.searchParams.has("request_key"))
      return Response.json(claims ? [stored] : []);
    if (url.pathname.endsWith("/brand_open_offer_order")) {
      claims++;
      return Response.json(stored);
    }
    if (
      url.pathname.endsWith("/brand_checkout_orders") &&
      init.method === "PATCH"
    ) {
      Object.assign(stored, JSON.parse(init.body));
      return new Response(null, { status: 204 });
    }
    throw new Error("Unexpected fixture URL");
  });
  const create = () =>
    brandCheckout(user, wid, "lifetime", "f0dd86b4-80f2-4178-b18c-f02bed80df38");
  await assert.rejects(create(), /configured test price/);
  assert.equal(claims, 0);
  fetchedPrice = validPrice;
  const url = await create();
  delete process.env.STRIPE_BRAND_LIFETIME_PRICE_ID;
  assert.equal(await create(), url);
  assert.equal(created.length, 1);
  assert.equal(created[0].params.metadata.order_id, order.id);
  assert.deepEqual(
    created[0].params.metadata,
    created[0].params.payment_intent_data.metadata,
  );
  assert.equal(created[0].params.line_items[0].price, stored.price_id);
  assert.equal(created[0].params.expires_at, opened / 1000 + 31 * 60);
  assert.equal(created[0].params.adaptive_pricing.enabled, false);
  assert.equal(
    created[0].options.idempotencyKey,
    "wearit-brands:checkout:" + order.id,
  );
  Date.now.mock.mockImplementation(() => Date.parse("2026-12-16T19:00:00Z"));
  await assert.rejects(create(), /unavailable/);
});
test("the fulfillment handler grants a verified paid order, ignores other payments and holds a refunded or disputed purchase", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SECRET_KEY = "fixture";
  const mutations = [];
  t.mock.method(globalThis, "fetch", async (request, init) => {
    const url = new URL(request.url ?? request);
    assert.equal(url.hostname, "127.0.0.1");
    if (url.pathname.endsWith("/brand_checkout_orders"))
      return Response.json(order);
    mutations.push({
      rpc: url.pathname.split("/").at(-1),
      data: JSON.parse(init.body),
    });
    return new Response(null, { status: 204 });
  });
  const stripe = {
    checkout: { sessions: { listLineItems: async () => items } },
    paymentIntents: {
      retrieve: async () => ({
        metadata: { app: "wearit_brands" },
        livemode: false,
      }),
    },
  };
  await applyBrandBillingEvent(
    event("checkout.session.completed", {
      ...session,
      metadata: { app: "wearit" },
    }),
    stripe,
  );
  await applyBrandBillingEvent(
    event("checkout.session.completed", {
      ...session,
      payment_status: "unpaid",
    }),
    stripe,
  );
  assert.equal(mutations.length, 0);
  await applyBrandBillingEvent(
    event("checkout.session.completed", session),
    stripe,
  );
  await applyBrandBillingEvent(
    event("charge.refunded", { payment_intent: session.payment_intent }),
    stripe,
  );
  await applyBrandBillingEvent(
    event("charge.dispute.created", { payment_intent: session.payment_intent }),
    stripe,
  );
  assert.deepEqual(
    mutations.map((x) => x.rpc),
    ["brand_confirm_payment", "brand_hold_payment", "brand_hold_payment"],
  );
  assert.equal(mutations[0].data.p_paid, 17910);
  assert.equal(mutations[0].data.p_order, order.id);
  assert.equal(mutations[2].data.p_intent, session.payment_intent);
  const taxedSession = {
    ...session,
    automatic_tax: { enabled: true, status: "complete" },
    total_details: { amount_discount: 1990, amount_tax: 1000 },
  };
  const taxedLine = {
    ...line,
    amount_tax: 1000,
    price: { ...line.price, tax_behavior: "unspecified" },
  };
  await applyBrandBillingEvent(event("checkout.session.completed", taxedSession), {
    ...stripe,
    checkout: { sessions: { listLineItems: async () => ({ data: [taxedLine], has_more: false }) } },
  });
  assert.equal(mutations.at(-1).data.p_paid, 16910);
});

test("new and legacy recurring offers use subscription Checkout with the verified tier price and interval", async (t) => {
  const now = Date.parse("2026-12-16T19:00:00Z");
  t.mock.method(Date, "now", () => now);
  Object.assign(process.env, {
    STRIPE_BRANDS_SECRET_KEY: "sk_test_fixture", STRIPE_BRAND_MONTHLY_PRICE_ID: "price_month",
    STRIPE_BRAND_YEARLY_PRICE_ID: "price_year", NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_SECRET_KEY: "fixture",
    BRAND_CHECKOUT_TEST_USER_IDS: "owner",
  });
  const user = { id: "owner" }, wid = "workspace";
  let intervalMismatch = true;
  const prices = {
    monthly:["pro","monthly",9900,"price_month"],
    yearly:["pro","yearly",99000,"price_year"],
  };
  for (const [tier,cents] of [["starter",1900],["pro",4900],["max",9900]]) {
    for (const period of ["monthly","yearly"]) {
      const key = tier+"_"+period;
      const id = "price_"+key;
      const envKey = "STRIPE_BRAND_"+key.toUpperCase()+"_PRICE_ID";
      const original = process.env[envKey];
      t.after(()=>{if(original === undefined) delete process.env[envKey]; else process.env[envKey]=original;});
      process.env[envKey] = id;
      prices[key]=[tier,period,cents*(period==="yearly"?10:1),id];
    }
  }
  const lookup = id=>Object.values(prices).find(row=>row[3]===id);
  const created = [], stripe = brandStripe();
  t.mock.method(Object.getPrototypeOf(stripe.prices), "retrieve", async (id) => ({
    id, active: true, currency: "usd", livemode: false, billing_scheme: "per_unit", type: "recurring",
    unit_amount: lookup(id)[2],
    recurring: { interval: lookup(id)[1] === "monthly" ? "month" : "year", interval_count: intervalMismatch ? 2 : 1, usage_type: "licensed" },
  }));
  t.mock.method(Object.getPrototypeOf(stripe.checkout.sessions), "create", async (params) => {
    created.push(params);
    return { id: "cs_test_sub", expires_at: now / 1000 + 3600, livemode: false, url: "https://checkout.stripe.com/fixture" };
  });
  t.mock.method(globalThis, "fetch", async (req, init) => {
    const path = new URL(req.url ?? req).pathname;
    if (path.endsWith("/brand_members")) return Response.json({ role: "owner", brand_workspaces: { owner_id: user.id } });
    if (path.endsWith("/brand_checkout_orders") && init.method !== "PATCH") return Response.json([]);
    if (path.endsWith("/brand_open_offer_order")) {
      const args = JSON.parse(init.body);
      const [tier,period,amount,priceId]=prices[args.p_offer];
      assert.equal(args.p_cents,amount);
      assert.equal(args.p_price,priceId);
      return Response.json({ id: order.id, owner_id: user.id, workspace_id: wid, offer: period, plan: tier,
        price_id: args.p_price, list_cents: args.p_cents, created_at: new Date(now).toISOString() });
    }
    if (path.endsWith("/brand_checkout_orders") && init.method === "PATCH") return new Response(null, { status: 204 });
    throw Error("Unexpected fixture URL: " + path);
  });
  for (const [offer,[,period,,priceId]] of Object.entries(prices)) {
    intervalMismatch = true;
    await assert.rejects(brandCheckout(user, wid, offer, "key"), /Stripe price|configured test price/);
    intervalMismatch = false;
    await brandCheckout(user, wid, offer, "key");
    const params = created.at(-1);
    assert.equal(params.mode, "subscription");
    assert.deepEqual(params.line_items,[{price:priceId,quantity:1}]);
    assert.deepEqual(params.subscription_data.metadata, { app: "wearit_brands", order_id: order.id, owner_id: user.id, offer:period });
    assert.equal(params.customer_creation, undefined);
    assert.equal(params.payment_intent_data, undefined);
  }
});

test("subscription invoices bind to the original order, settle each paid period, and route refunds and cancellations", async (t) => {
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_SECRET_KEY: "fixture",
    STRIPE_BRANDS_SECRET_KEY: "sk_test_fixture", STRIPE_BRANDS_WEBHOOK_SECRET: "whsec_fixture",
  });
  const stored = { ...order, plan: "pro", offer: "monthly", owner_id: "owner", list_cents: 9900 };
  const metadata = { app: "wearit_brands", order_id: stored.id, owner_id: "owner", offer: "monthly" };
  const sub = "sub_fixture", customer = "cus_fixture";
  const checkout = { ...session, mode: "subscription", metadata, subscription: sub, customer };
  const grants = [], holds = [], endings = [];
  t.mock.method(globalThis, "fetch", async (req, init) => {
    const path = new URL(req.url ?? req).pathname;
    if (path.endsWith("/brand_checkout_orders")) return Response.json(stored);
    const payload = JSON.parse(init.body);
    if (path.endsWith("/brand_bind_subscription")) Object.assign(stored, { customer_id: payload.p_customer, subscription_id: payload.p_subscription });
    else if (path.endsWith("/brand_confirm_invoice")) grants.push(payload);
    else if (path.endsWith("/brand_hold_payment")) holds.push(payload);
    else if (path.endsWith("/brand_end_subscription")) endings.push(payload);
    else throw Error("Unexpected fixture URL: " + path);
    return new Response(null, { status: 204 });
  });
  const stripe = brandStripe();
  t.mock.method(Object.getPrototypeOf(stripe.checkout.sessions), "list", async () => ({ data: [checkout], has_more: false }));
  t.mock.method(Object.getPrototypeOf(stripe.paymentIntents), "retrieve", async () => ({ id: "pi_initial", metadata: {}, livemode: false }));
  const initial = {
    id: "in_initial", parent: { subscription_details: { subscription: sub, metadata } }, customer,
    status: "paid", billing_reason: "subscription_create", livemode: false, currency: "usd", amount_paid: 9900, total: 9900,
    lines: { data: [{ pricing: { price_details: { price: stored.price_id } }, quantity: 1, currency: "usd",
      parent: { subscription_item_details: { proration: false, subscription: sub } },
      period: { start: 1797462000, end: 1800140400 } }], has_more: false },
  };
  t.mock.method(Object.getPrototypeOf(stripe.invoicePayments), "list", async (params) => params.invoice
    ? { data: [{ amount_paid: 9900, invoice: params.invoice, currency: "usd", livemode: false,
      payment: { type: "payment_intent", payment_intent: "pi_" + params.invoice } }], has_more: false }
    : { data: [{ invoice: initial }], has_more: false });
  async function deliver(type, object) {
    const body = JSON.stringify(event(type, object));
    const signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret: "whsec_fixture" });
    return (await POST(new Request("http://localhost/api/brands/billing/webhook", {
      method: "POST", body, headers: { "stripe-signature": signature },
    }))).status;
  }
  // The first paid invoice can arrive before checkout.completed.
  assert.equal(await deliver("invoice.paid", initial), 200);
  assert.equal(stored.subscription_id, sub);
  assert.equal(await deliver("checkout.session.completed", checkout), 200);
  assert.equal(grants.length, 1);
  assert.equal(grants[0].p_invoice, initial.id);
  assert.equal(grants[0].p_paid, 9900);
  const nextLine = { ...initial.lines.data[0], period: { start: 1800140400, end: 1802818800 } };
  const renewal = { ...initial, id: "in_renewal", billing_reason: "subscription_cycle", lines: { data: [nextLine], has_more: false } };
  assert.equal(await deliver("invoice.paid", renewal), 200);
  assert.equal(grants[1].p_start, new Date(nextLine.period.start * 1000).toISOString());
  assert.equal(await deliver("invoice.paid", { ...renewal, customer: "another_customer" }), 400);
  assert.equal(await deliver("invoice.paid", { ...renewal, amount_paid: 1 }), 400);
  assert.equal(await deliver("invoice.payment_failed", renewal), 200);
  assert.equal(grants.length, 2);
  assert.equal(await deliver("charge.refunded", { payment_intent: "pi_initial" }), 200);
  assert.equal(holds[0].p_intent, "pi_initial");
  assert.equal(await deliver("customer.subscription.deleted", { id: sub, customer, metadata, status: "canceled" }), 200);
  assert.deepEqual(endings[0], { p_order: stored.id, p_subscription: sub });
});

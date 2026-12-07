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
  const user = {
      id: "9ce03542-cf2b-4fe6-af20-61b935194a6e",
      email: "fixture@example.test",
    },
    wid = "c74ab120-c85b-4f74-bca0-f7d1ab154629";
  process.env.STRIPE_BRANDS_SECRET_KEY = "sk_test_fixture";
  process.env.STRIPE_BRAND_STARTER_PRICE_ID = "price_starter";
  process.env.BRAND_CHECKOUT_TEST_USER_IDS = user.id;
  process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SECRET_KEY = "fixture";
  const stored = {
    ...order,
    plan: "starter",
    owner_id: user.id,
    workspace_id: wid,
    session_id: null,
    created_at: new Date().toISOString(),
  };
  const validPrice = {
    ...line.price,
    active: true,
    billing_scheme: "per_unit",
  };
  let fetchedPrice = { ...validPrice, unit_amount: 1 };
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
    if (url.pathname.endsWith("/brand_open_checkout_order"))
      return Response.json(stored);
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
    brandCheckout(user, wid, "starter", "f0dd86b4-80f2-4178-b18c-f02bed80df38");
  await assert.rejects(create(), /configured test price/);
  fetchedPrice = validPrice;
  const url = await create();
  assert.equal(await create(), url);
  assert.equal(created.length, 1);
  assert.equal(created[0].params.metadata.order_id, order.id);
  assert.deepEqual(
    created[0].params.metadata,
    created[0].params.payment_intent_data.metadata,
  );
  assert.equal(created[0].params.line_items[0].price, order.price_id);
  assert.equal(created[0].params.adaptive_pricing.enabled, false);
  assert.equal(
    created[0].options.idempotencyKey,
    "wearit-brands:checkout:" + order.id,
  );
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

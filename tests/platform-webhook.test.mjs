import { test } from "node:test";
import assert from "node:assert/strict";
import Stripe from "stripe";
import { handleBillingEvent } from "../src/lib/platform/billing.ts";
import { POST } from "../src/app/api/billing/webhook/route.ts";

const user = "00000000-0000-4000-8000-000000000001",
  meta = { app: "wearit", user_id: user, plan: "basic" };
const event = (type, object) => ({
  id: "evt_" + type,
  type,
  created: 1000000000,
  data: { object },
  livemode: false,
});
test("signed Stripe event route rejects invalid signatures and acknowledges unrelated events without contacting a provider", async () => {
  process.env.STRIPE_SECRET_KEY = "sk_test_fixture";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_fixture";
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY),
    body = JSON.stringify(event("customer.created", { id: "cus_test" }));
  const signed = stripe.webhooks.generateTestHeaderString({
    payload: body,
    secret: process.env.STRIPE_WEBHOOK_SECRET,
  });
  const req = (payload, signature) =>
    new Request("http://localhost:3000/api/billing/webhook", {
      method: "POST",
      body: payload,
      headers: { "Stripe-Signature": signature },
    });
  assert.equal((await POST(req(body, signed))).status, 200);
  assert.equal((await POST(req(body + " ", signed))).status, 400);
});
test("fulfillment classifies invoice, one-time Checkout, declined payment and refund snapshot events", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
  process.env.SUPABASE_SECRET_KEY = "secret-test";
  process.env.STRIPE_BASIC_PRICE_ID = "price_basic";
  process.env.STRIPE_STYLE_PASS_PRICE_ID = "price_pass";
  const effects = [];
  t.mock.method(globalThis, "fetch", async (request, init) => {
    const url = new URL(request.url ?? request);
    assert.equal(url.hostname, "127.0.0.1");
    if (url.pathname.endsWith("/profiles"))
      return Response.json([{ user_id: user }]);
    if (url.pathname.endsWith("/wearit_billing_event")) {
      effects.push(JSON.parse(init.body));
      return new Response(null, { status: 204 });
    }
    throw new Error("Unexpected fixture URL");
  });
  const sub = {
    id: "sub_test",
    customer: "cus_test",
    metadata: meta,
    items: { data: [{ price: { id: "price_basic" }, current_period_end: 60 }] },
    status: "past_due",
    ended_at: null,
  };
  const stripe = {
    subscriptions: { retrieve: async () => sub },
    checkout: {
      sessions: {
        listLineItems: async () => ({
          data: [{ price: { id: "price_pass" }, quantity: 1 }],
        }),
      },
    },
    invoicePayments: {
      list: async () => ({
        data: [
          { payment: { type: "payment_intent", payment_intent: "pi_invoice" } },
        ],
      }),
    },
  };
  const invoice = {
    id: "in_test",
    parent: {
      subscription_details: { subscription: "sub_test", metadata: meta },
    },
    customer: "cus_test",
    currency: "usd",
    status: "paid",
    amount_paid: 900,
    billing_reason: "subscription_cycle",
    lines: {
      data: [
        {
          period: { start: 30, end: 60 },
          quantity: 1,
          parent: { subscription_item_details: { proration: false } },
          pricing: { price_details: { price: "price_basic" } },
        },
      ],
    },
  };
  const session = {
    id: "cs_test",
    customer: "cus_test",
    metadata: { ...meta, plan: "style_pass" },
    currency: "usd",
    mode: "payment",
    payment_status: "paid",
    amount_total: 2900,
    created: 42,
    payment_intent: "pi_pass",
  };
  await handleBillingEvent(
    event("checkout.session.completed", { ...session, mode: "subscription" }),
    stripe,
  );
  await handleBillingEvent(
    event("checkout.session.completed", {
      ...session,
      payment_status: "unpaid",
    }),
    stripe,
  );
  await handleBillingEvent(
    event("invoice.paid", { ...invoice, parent: null }),
    stripe,
  );
  assert.equal(effects.length, 0);
  await handleBillingEvent(event("invoice.paid", invoice), stripe);
  await handleBillingEvent(
    event("checkout.session.async_payment_succeeded", session),
    stripe,
  );
  await handleBillingEvent(event("invoice.payment_failed", invoice), stripe);
  await handleBillingEvent(
    event("charge.refunded", {
      customer: "cus_test",
      currency: "usd",
      payment_intent: "pi_pass",
      amount_refunded: 1450,
    }),
    stripe,
  );
  const [monthly, once, decline, refund] = effects.map((e) => e.p_data);
  assert.deepEqual(
    [
      monthly.id,
      monthly.search,
      monthly.tryon,
      monthly.start,
      monthly.end,
      monthly.intent,
    ],
    ["in_test", 20, 10, 30, 60, "pi_invoice"],
  );
  assert.deepEqual(
    [once.id, once.search, once.tryon, once.amount],
    ["cs_test", 60, 40, 2900],
  );
  assert.deepEqual([decline.op, decline.status], ["subscription", "past_due"]);
  assert.deepEqual([refund.op, refund.amount], ["refund", 1450]);
});

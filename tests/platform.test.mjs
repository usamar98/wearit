import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import Stripe from "stripe";
import { schema, seedUsers, alice, bob } from "./platform-fixture.mjs";

let db;
before(async () => {
  db = new PGlite();
  await db.exec(schema);
  await db.exec(seedUsers);
});
after(async () => {
  await db?.close();
});
const row = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const reserve = (user, key, kind = "search", cost = 1000, cap = 1000000) =>
  row("select wearit_reserve($1,$2,$3,$4,$5,$5,3,false) as r", [
    user,
    key,
    kind,
    cost,
    cap,
  ]).then((r) => r.r);
const event = (id, type, obj) =>
  row("select wearit_billing_event($1,$2,$3,3)", [
    id,
    type,
    JSON.stringify(obj),
  ]);
test("reservations are idempotent, enforce allowance, reject cross-user recovery, and release on confirmed failure", async () => {
  const first = await reserve(alice, "search-1"),
    retry = await reserve(alice, "search-1");
  assert.equal(first.fresh, true);
  assert.equal(first.id, retry.id);
  assert.equal(retry.fresh, false);
  await assert.rejects(reserve(alice, "search-1", "ai"), /conflict/);
  await Promise.all([reserve(alice, "search-2"), reserve(alice, "search-3")]);
  await assert.rejects(reserve(alice, "search-4"), /insufficient/);
  await assert.rejects(
    row("select wearit_settle($1,$2,'released')", [bob, first.id]),
    /no rows/,
  );
  await row("select wearit_settle($1,$2,'released')", [alice, first.id]);
  await row("select wearit_settle($1,$2,'released')", [alice, first.id]);
  const replacement = await reserve(alice, "search-4");
  await row("select wearit_settle($1,$2,'committed')", [alice, replacement.id]);
  await assert.rejects(
    row("select wearit_settle($1,$2,'released')", [alice, replacement.id]),
    /Already settled/,
  );
  await assert.rejects(
    reserve(bob, "expensive", "ai", 1000000, 1000000),
    /limit/,
  );
});
test("separate paid checkout event IDs grant once and a refund preceding fulfillment cannot resurrect credits", async () => {
  const purchase = {
    op: "purchase",
    user: bob,
    id: "cs_one",
    intent: "pi_one",
    plan: "style_pass",
    search: 60,
    tryon: 40,
    amount: 2900,
    start: Math.floor(Date.now() / 1000) - 100,
  };
  await event("evt_complete", "checkout.session.completed", purchase);
  await event(
    "evt_async",
    "checkout.session.async_payment_succeeded",
    purchase,
  );
  await event("evt_complete", "checkout.session.completed", purchase);
  const b = await row(
    "select count(*)::int as n,sum(tryon_quota)::int as t from credit_balances where payment_id='cs_one'",
  );
  assert.equal(b.n, 1);
  assert.equal(b.t, 40);
  await event("evt_refund", "charge.refunded", {
    op: "refund",
    intent: "pi_late",
    amount: 2900,
    user: bob,
  });
  await event("evt_late", "checkout.session.completed", {
    ...purchase,
    id: "cs_late",
    intent: "pi_late",
  });
  assert.equal(
    Number(
      (
        await row(
          "select entitled_ratio from credit_balances where payment_id='cs_late'",
        )
      ).entitled_ratio,
    ),
    0,
  );
  await event("evt_partial", "charge.refunded", {
    op: "refund",
    intent: "pi_one",
    amount: 1450,
    user: bob,
  });
  assert.equal(
    Number(
      (
        await row(
          "select entitled_ratio from credit_balances where payment_id='cs_one'",
        )
      ).entitled_ratio,
    ),
    0.5,
  );
});
test("annual invoices unlock one calendar month, renew once, and respect terminal cancellation delivered out of order", async () => {
  const now = Math.floor(Date.now() / 1000),
    start = now - 90 * 86400;
  const sub = {
    op: "subscription",
    user: alice,
    plan: "annual",
    sub: "sub_a",
    eventTime: 30,
    status: "active",
    end: start + 365 * 86400,
  };
  await event("evt_active", "customer.subscription.updated", sub);
  await event("evt_paid", "invoice.paid", {
    op: "purchase",
    user: alice,
    sub: "sub_a",
    id: "in_annual",
    intent: "pi_annual",
    amount: 7900,
    plan: "annual",
    search: 20,
    tryon: 10,
    start,
    end: sub.end,
  });
  await row("select wearit_sync_credits($1,3)", [alice]);
  await row("select wearit_sync_credits($1,3)", [alice]);
  const good = await row(
    "select count(*)::int as n,sum(tryon_quota)::int as t,max(expires_at)>now() as active from credit_balances where payment_id='in_annual'",
  );
  assert.deepEqual(good, { n: 1, t: 10, active: true });
  await event("evt_ended", "customer.subscription.deleted", {
    ...sub,
    eventTime: 40,
    status: "canceled",
    cancelled: now - 2,
  });
  await event("evt_old", "customer.subscription.updated", {
    ...sub,
    eventTime: 20,
  });
  assert.equal(
    (await row("select status from subscriptions where id='sub_a'")).status,
    "canceled",
  );
  assert.equal(
    (
      await row(
        "select expires_at<now() as expired from credit_balances where payment_id='in_annual'",
      )
    ).expired,
    true,
  );
});
test("the member Data API isolates profile, balance, and storage records and reserves privileged writes for the server", async () => {
  await db.exec(
    `insert into storage.objects(bucket_id,name) values('wearit-private','${alice}/private/a.jpg'),('wearit-private','${bob}/private/b.jpg')`,
  );
  await db.exec(`set role authenticated; set app_test.uid='${alice}';`);
  try {
    assert.equal((await row("select count(*)::int as n from profiles")).n, 1);
    assert.equal((await row("select user_id from profiles")).user_id, alice);
    assert.equal(
      (
        await row(
          "select count(*)::int as n from credit_balances where user_id=$1",
          [bob],
        )
      ).n,
      0,
    );
    assert.equal(
      (await row("select count(*)::int as n from storage.objects")).n,
      1,
    );
    assert.match(
      (await row("select name from storage.objects")).name,
      new RegExp(alice),
    );
    await assert.rejects(
      row("select wearit_sync_credits($1,100000)", [alice]),
      /permission denied/,
    );
    await assert.rejects(
      row("update profiles set stripe_customer_id='changed'"),
      /permission denied/,
    );
  } finally {
    await db.exec("reset role");
  }
});
test("one active subscription checkout per customer survives concurrent clicks and plan changes", async () => {
  const id = crypto.randomUUID(),
    next = crypto.randomUUID();
  const r1 = await row("select wearit_checkout_claim($1,'basic',$2) as v", [
      alice,
      id,
    ]),
    r2 = await row("select wearit_checkout_claim($1,'basic',$2) as v", [
      alice,
      next,
    ]);
  assert.equal(r1.v.attempt, r2.v.attempt);
  await assert.rejects(
    row("select wearit_checkout_claim($1,'annual',$2)", [alice, next]),
    /already in progress/,
  );
});
test("Stripe rejects altered raw bodies and mismatched signing secrets", () => {
  const stripe = new Stripe("sk_test_unit_only"),
    payload = JSON.stringify({
      id: "evt_unit",
      object: "event",
      type: "invoice.paid",
      data: { object: {} },
    }),
    secret = "whsec_local_unit";
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
  assert.equal(
    stripe.webhooks.constructEvent(payload, header, secret).id,
    "evt_unit",
  );
  assert.throws(() =>
    stripe.webhooks.constructEvent(payload + " ", header, secret),
  );
  assert.throws(() => stripe.webhooks.constructEvent(payload, header, "wrong"));
});

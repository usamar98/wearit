import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { schema } from "./platform-fixture.mjs";

let db;
before(async () => {
  db = new PGlite();
  await db.exec(schema);
});
after(async () => {
  await db?.close();
});
async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
async function account() {
  const user = randomUUID();
  await db.query("insert into auth.users(id) values($1)", [user]);
  const { wid } = await one("select brand_create_workspace($1,'Studio') wid", [
    user,
  ]);
  return { user, wid };
}
async function order({ user, wid }, params = {}) {
  const { id } = await one(
    "insert into brand_checkout_orders(owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit) values ($1,$2,gen_random_uuid(),$3,'p_test',19900,$4,$5,$6) returning id",
    [
      user,
      wid,
      params.plan ?? "starter",
      params.generation ?? 3,
      params.research ?? 5,
      params.workspaceLimit ?? 1,
    ],
  );
  return id;
}
function grant(id, at = new Date()) {
  return one("select brand_confirm_payment($1,$2,$3,'cus_fixture',19900,$4)", [
    id,
    "cs_" + id,
    "pi_" + id,
    at.toISOString(),
  ]);
}
test("live and sandbox purchases have separate credit pools and workspace allowances", async () => {
  const {user,wid}=await account();
  const purchase=await order({user,wid},{generation:3,workspaceLimit:3});
  await grant(purchase);
  await assert.rejects(one("select brand_create_workspace($1,'Second',true)",[user]),/limit/);
  const {o}=await one("select brand_open_checkout_order($1,$2,$3,'starter','price_live_fixture',19900,2,1,2,true) o",[user,wid,randomUUID()]);
  assert.equal(o.live_mode,true);
  await assert.rejects(one("select brand_confirm_payment($1,'cs_test_wrong','pi_wrong',null,19900,now())",[o.id]),/live checkout/);
  await one("select brand_confirm_payment($1,$2,$3,null,19900,now())",[o.id,"cs_live_"+o.id,"pi_live_"+o.id]);
  const reserveLive=(credits)=>one("select brand_reserve_job($1,$2,$3,'fixture','scrapecreators','research',$4,1000,'{}','starter',1000000,10,5,1000000,0,null,8000000,true)",[wid,user,randomUUID(),credits]);
  await assert.rejects(reserveLive(2),/credit/i);
  await reserveLive(1);
  const {research}=await one("select research from brand_entitlements where id=$1",[purchase]);
  assert.equal(research,5);
  await one("select brand_create_workspace($1,'Second',true)",[user]);
});
function hold(id) {
  return one("select brand_hold_payment($1,$2,'charge.refunded')", [
    "refund_" + id,
    "pi_" + id,
  ]);
}
async function reserve({ user, wid }, key, overrides = {}) {
  const o = {
    provider: "fal",
    kind: "generation",
    credits: 1,
    estimate: 50000,
    payload: { subject: key },
    minimum: "starter",
    ceiling: 25000000,
    daily: 100,
    concurrency: 10,
    dailyUsd: 10000000,
    balance: 33000000,
    date: new Date().toISOString(),
    ...overrides,
  };
  return (
    await one(
      "select brand_reserve_job($1,$2,$3,'test',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,8000000) r",
      [
        wid,
        user,
        key,
        o.provider,
        o.kind,
        o.credits,
        o.estimate,
        JSON.stringify(o.payload),
        o.minimum,
        o.ceiling,
        o.daily,
        o.concurrency,
        o.dailyUsd,
        o.balance,
        o.date,
      ],
    )
  ).r;
}
const settle = (j, state, cost = null) =>
  one("select brand_settle_job($1,$2,'{}',$3)", [j, state, cost]);
test("an order grants one year once, with separate balances, and refunds cannot resurrect spendable units", async () => {
  const a = await account(),
    id = await order(a),
    time = new Date();
  await grant(id, time);
  await grant(id, time);
  assert.deepEqual(
    await one(
      "select generation,research,expires_at=purchased_at+interval '365 days' term from brand_entitlements where id=$1",
      [id],
    ),
    { generation: 3, research: 5, term: true },
  );
  assert.equal(
    Number(
      (
        await one(
          "select count(*) c from brand_credit_ledger where entitlement_id=$1",
          [id],
        )
      ).c,
    ),
    2,
  );
  const r = await reserve(a, "single"),
    replay = await reserve(a, "single");
  assert.equal(r.fresh, true);
  assert.equal(replay.fresh, false);
  assert.equal(r.job.id, replay.job.id);
  await assert.rejects(
    reserve(a, "single", { payload: { subject: "changed" } }),
    /key already used/,
  );
  await settle(r.job.id, "requires_reconciliation", 20000);
  assert.equal(
    (await one("select generation from brand_entitlements where id=$1", [id]))
      .generation,
    2,
  );
  await settle(r.job.id, "failed");
  await settle(r.job.id, "failed");
  assert.equal(
    (await one("select generation from brand_entitlements where id=$1", [id]))
      .generation,
    3,
  );
  await assert.rejects(settle(r.job.id, "completed"), /Conflicting/);
  const research = await reserve(a, "research", {
    provider: "scrapecreators",
    kind: "research",
    credits: 2,
  });
  await settle(research.job.id, "completed");
  assert.deepEqual(
    await one(
      "select generation,research from brand_entitlements where id=$1",
      [id],
    ),
    { generation: 3, research: 3 },
  );
  const outstanding = await reserve(a, "refund-pending");
  await hold(id);
  await hold(id);
  await settle(outstanding.job.id, "failed");
  await grant(id);
  assert.deepEqual(
    await one(
      "select generation,research,state from brand_entitlements where id=$1",
      [id],
    ),
    { generation: 0, research: 0, state: "on_hold" },
  );
  const early = await order(a);
  await hold(early);
  await grant(early);
  assert.deepEqual(
    await one("select generation,state from brand_entitlements where id=$1", [
      early,
    ]),
    { generation: 0, state: "on_hold" },
  );
});
test("workspace, membership, plan, expiration, concurrent requests and dollar ceilings are enforced before a charge", async () => {
  const a = await account(),
    other = await account();
  await assert.rejects(reserve(a, "unpaid"), /qualifying active/);
  await assert.rejects(
    one("select brand_create_workspace($1,'Second')", [a.user]),
    /Workspace limit/,
  );
  const id = await order(a, { plan: "pro", workspaceLimit: 3 });
  await grant(id);
  const { wid } = await one("select brand_create_workspace($1,'Second') wid", [
    a.user,
  ]);
  await assert.rejects(
    reserve({ wid, user: other.user }, "intruder"),
    /access denied/,
  );
  await assert.rejects(
    reserve(a, "max", { minimum: "max" }),
    /qualifying active/,
  );
  await assert.rejects(reserve(a, "paused", { ceiling: 0 }), /paused/);
  await assert.rejects(
    reserve(a, "old-balance", { date: "2020-01-01T00:00:00Z" }),
    /Verify provider balance/,
  );
  await assert.rejects(
    reserve(a, "reserve", { balance: 8000001 }),
    /Verify provider balance/,
  );
  await assert.rejects(reserve(a, "ceiling", { ceiling: 20000 }), /ceiling/);
  await assert.rejects(
    reserve(a, "daily-cost", { dailyUsd: 20000 }),
    /Daily usage/,
  );
  const active = await reserve(a, "one");
  await assert.rejects(
    reserve(a, "over-concurrency", { concurrency: 1 }),
    /Concurrent/,
  );
  await assert.rejects(reserve(a, "over-daily", { daily: 1 }), /Daily usage/);
  await one("select brand_submit_job($1,'request-1')", [active.job.id]);
  await one("select brand_submit_job($1,'request-1')", [active.job.id]);
  await assert.rejects(
    one("select brand_submit_job($1,'other-id')", [active.job.id]),
    /Conflicting/,
  );
  await settle(active.job.id, "completed", 40000);
  await reserve({ wid, user: a.user }, "second-workspace", { credits: 2 });
  await assert.rejects(reserve(a, "overdraft"), /Insufficient/);
  assert.equal(
    (await one("select generation from brand_entitlements where id=$1", [id]))
      .generation,
    0,
  );
  const expired = await order(other);
  await grant(expired, new Date(Date.now() - 366 * 86400_000));
  await assert.rejects(reserve(other, "expired"), /qualifying active/);
  await db.exec("set role authenticated");
  try {
    await one("select set_config('app_test.uid',$1,false)", [other.user]);
    assert.equal(
      (
        await one(
          "select count(*)::int n from brand_jobs where workspace_id=$1",
          [a.wid],
        )
      ).n,
      0,
    );
    await assert.rejects(grant(id), /permission denied/);
    await assert.rejects(
      one("update brand_entitlements set generation=900"),
      /permission denied/,
    );
  } finally {
    await db.exec("reset role");
  }
});
test("paid reservations allocate across credit lots without charging the consumer balance", async () => {
  const a = await account(),
    first = await order(a),
    second = await order(a);
  await Promise.all([grant(first), grant(second)]);
  const consumerBefore = await one(
    "select to_jsonb(b) b from credit_balances b where user_id=$1",
    [a.user],
  );
  const requests = await Promise.allSettled(
    Array.from({ length: 7 }, (_, i) => reserve(a, "try-" + i, { credits: 2 })),
  );
  assert.equal(requests.filter((r) => r.status === "fulfilled").length, 3);
  assert.equal(
    (
      await one(
        "select sum(generation)::int n from brand_entitlements where owner_id=$1",
        [a.user],
      )
    ).n,
    0,
  );
  assert.deepEqual(
    await one("select to_jsonb(b) b from credit_balances b where user_id=$1", [
      a.user,
    ]),
    consumerBefore,
  );
});
test("checkout orders enforce ownership, original offer, retry key and a per-owner hourly limit", async () => {
  const a = await account(),
    b = await account(),
    key = randomUUID();
  const open = (user, once, price = "price_starter") =>
    one(
      "select brand_open_checkout_order($1,$2,$3,'starter',$4,19900,150,100,1) o",
      [user, a.wid, once, price],
    ).then((r) => r.o);
  await assert.rejects(open(b.user, key), /Workspace access denied/);
  const saved = await open(a.user, key);
  assert.equal((await open(a.user, key, "other")).price_id, "price_starter");
  for (let i = 0; i < 11; i++) await open(a.user, randomUUID());
  await assert.rejects(open(a.user, randomUUID()), /Checkout limit/);
  assert.equal((await open(a.user, key)).id, saved.id);
});
test("reviewing a partial refund restores only prorated unused credits, including after a pending job fails", async () => {
  const a = await account(),
    id = await order(a, { generation: 10, research: 10 }),
    reviewKey = randomUUID();
  await grant(id);
  const spent = await reserve(a, "used", { credits: 2 }),
    pending = await reserve(a, "pending", { credits: 6 });
  await settle(spent.job.id, "completed");
  await hold(id);
  const review = (count = 1, cents = 9950) =>
    one(
      "select brand_review_payment($1,$2,$3,$4,'operator-fixture','sandbox-refund')",
      [id, reviewKey, count, cents],
    );
  await assert.rejects(review(2), /Review all current/);
  await review();
  await review();
  assert.deepEqual(
    await one(
      "select generation,research,state from brand_entitlements where id=$1",
      [id],
    ),
    { generation: 0, research: 5, state: "active" },
  );
  await hold(id);
  await settle(pending.job.id, "failed");
  await settle(pending.job.id, "failed");
  assert.deepEqual(
    await one(
      "select generation,research,state from brand_entitlements where id=$1",
      [id],
    ),
    { generation: 3, research: 5, state: "active" },
  );
  await assert.rejects(review(1, 19900), /Conflicting review/);
  await one(
    "select brand_hold_payment('new-fixture-dispute',$1,'charge.dispute.created')",
    ["pi_" + id],
  );
  await one(
    "select brand_review_payment($1,$2,2,0,'operator-fixture','lost-dispute')",
    [id, randomUUID()],
  );
  assert.deepEqual(
    await one(
      "select generation,research,state from brand_entitlements where id=$1",
      [id],
    ),
    { generation: 0, research: 0, state: "on_hold" },
  );
  await db.exec("set role authenticated");
  try {
    await assert.rejects(review(), /permission denied/);
  } finally {
    await db.exec("reset role");
  }
});

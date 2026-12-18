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
test("complimentary testing covers only the verified owner's own jobs and keeps provider budgets and paid balances intact", async () => {
  const owner = await account();
  const editor = await account();
  const enable = "update auth.users set raw_app_meta_data = '{\"wearbrief_test_access\":true}', email_confirmed_at = now(), email = $2 where id = $1";
  await db.query(enable, [owner.user, "brand-tester@example.test"]);
  await db.query("insert into brand_members values ($1,$2,'editor'),($3,$4,'editor')",
    [owner.wid, editor.user, editor.wid, owner.user]);
  const max = { minimum: "max" };
  await assert.rejects(reserve({ wid: owner.wid, user: editor.user }, "borrow-owner-access", max), /qualifying active brand plan/);
  await assert.rejects(reserve({ wid: editor.wid, user: owner.user }, "use-in-another-workspace", max), /qualifying active brand plan/);
  await assert.rejects(reserve(owner, "sponsored-ceiling", { ...max, ceiling: 1 }), /Provider spending ceiling/);
  await assert.rejects(reserve(owner, "sponsored-balance", { ...max, balance: 100 }), /Verify provider balance/);
  const generation = await reserve(owner, "sponsored-photo", max);
  assert.equal((await reserve(owner, "sponsored-photo", max)).job.id, generation.job.id);
  await assert.rejects(reserve(owner, "sponsored-busy", { ...max, concurrency: 1 }), /Concurrent job limit/);
  await settle(generation.job.id, "completed", 31000);
  await assert.rejects(reserve(owner, "sponsored-daily", { ...max, daily: 1 }), /Daily usage limit/);
  const billing = await one("select actual_micros, (select count(*)::int from brand_credit_ledger where job_id=$1) as entries from brand_jobs where id=$1", [generation.job.id]);
  assert.equal(Number(billing.actual_micros), 31000);
  assert.equal(billing.entries, 0);
  assert.equal((await one("select count(*)::int as n from brand_entitlements where owner_id=$1", [owner.user])).n, 0);

  const purchase = await order(owner, { plan: "max" });
  await grant(purchase);
  const radar = await reserve(owner, "sponsored-radar", { ...max, provider: "scrapecreators", kind: "research" });
  await settle(radar.job.id, "failed");
  assert.equal((await one("select research from brand_entitlements where id=$1", [purchase])).research, 5);
  await one("select brand_create_workspace($1,'Second workspace',true)", [owner.user]);
  await db.query("update auth.users set raw_app_meta_data='{}' where id=$1", [owner.user]);
  await assert.rejects(one("select brand_create_workspace($1,'Third workspace',true)", [owner.user]), /Workspace limit/);
  await reserve(owner, "paid-after-revocation", max);
  assert.equal((await one("select generation from brand_entitlements where id=$1", [purchase])).generation, 2);
});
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

test("monthly and yearly studio purchases grant the right tier and reject price, allowance and tier swaps",async()=>{
  for(const [tier,cents,generation,research,spaces] of [["starter",1900,150,100,1],["pro",4900,350,500,3],["max",9900,800,1500,10]]){
    for(const period of ["monthly","yearly"]){
      const a=await account(), key=randomUUID(), price=period==="yearly"?cents*10:cents;
      const begin=(amount=price,credits=generation)=>one(
        "select brand_open_offer_order($1,$2,$3,$4,'price_test',$5,$6,$7,$8,false) result",
        [a.user,a.wid,key,tier+"_"+period,amount,credits,research,spaces]);
      await assert.rejects(begin(1),/Invalid membership/);
      await assert.rejects(begin(price,generation+1),/Invalid membership/);
      const {result:o}=await begin();
      assert.equal(o.plan,tier);
      assert.equal(o.offer,period);
      assert.equal((await begin()).result.id,o.id);
      await assert.rejects(membershipOrder(a,"monthly",key),/Request key already used/);
      await one("select brand_confirm_invoice($1,$2,$3,$4,'cus_studio',$5,now(),now()+$6::interval)",
        [o.id,"in_"+o.id,"sub_"+o.id,"pi_"+o.id,price,period==="yearly"?"1 year":"1 month"]);
      const row=await one("select plan, generation, workspace_limit, credit_refresh_at is not null as refresh from brand_entitlements where order_id=$1",[o.id]);
      assert.deepEqual(row,{plan:tier,generation,workspace_limit:spaces,refresh:period==="yearly"});
    }
  }
});

async function membershipOrder(a, offer, requestKey = randomUUID(), live = false) {
  const { result } = await one(
    "select brand_open_offer_order($1,$2,$3,$4,$5,$6,150,100,1,$7) result",
    [a.user, a.wid, requestKey, offer, "price_" + offer, offer === "yearly" ? 99000 : 9900, live],
  );
  return result;
}

test("new orders resume by owner and offer, preserve lifetime access, and release expired attempts", async () => {
  const a = await account(), lifetime = await membershipOrder(a, "lifetime");
  assert.equal((await membershipOrder(a, "lifetime")).id, lifetime.id);
  await assert.rejects(membershipOrder(a, "monthly"), /already open/);
  await one("select brand_confirm_payment($1,$2,$3,'cus_life',9900,now())", [lifetime.id,"cs_"+lifetime.id,"pi_"+lifetime.id]);
  await one("select brand_confirm_payment($1,$2,$3,'cus_life',9900,now())", [lifetime.id,"cs_"+lifetime.id,"pi_"+lifetime.id]);
  const purchased = await one("select offer,plan,state,expires_at='infinity'::timestamptz lifetime,generation,research from brand_entitlements where id=$1",[lifetime.id]);
  assert.deepEqual(purchased,{offer:"lifetime",plan:"pro",state:"active",lifetime:true,generation:150,research:100});
  await assert.rejects(membershipOrder(a,"yearly"), /existing business membership/);
  const otherMode = await membershipOrder(a,"monthly",randomUUID(),true);
  assert.equal(otherMode.live_mode,true);
  const b=await account(), expired=await membershipOrder(b,"lifetime");
  await db.query("update brand_checkout_orders set checkout_expires=now()-interval '1 minute' where id=$1",[expired.id]);
  assert.notEqual((await membershipOrder(b,"monthly")).id,expired.id);
});

test("invoice replay and terminal events cannot duplicate subscriptions or extend a paid term", async () => {
  const a=await account(), o=await membershipOrder(a,"monthly"), sub="sub_"+o.id, customer="cus_"+o.id;
  const start=new Date(Date.now()-30*86400_000), mid=new Date(Date.now()-86400_000), end=new Date(Date.now()+29*86400_000);
  const invoice=(id,from,to)=>one("select brand_confirm_invoice($1,$2,$3,$4,$5,9900,$6,$7)",[o.id,id,sub,"pi_"+id,customer,from.toISOString(),to.toISOString()]);
  await one("select brand_bind_subscription($1,$2,$3,$4)",[o.id,"cs_"+o.id,sub,customer]);
  await assert.rejects(membershipOrder(a,"yearly"),/existing business membership/);
  // Renewal may arrive before an earlier month's payment webhook.
  await invoice("in_next",mid,end);
  await invoice("in_prior",start,mid);
  await invoice("in_next",mid,end);
  await assert.rejects(invoice("in_overlap",mid,end),/Overlapping/);
  await assert.rejects(invoice("in_next",start,mid),/Conflicting/);
  assert.equal((await one("select count(*)::integer n from brand_entitlements where order_id=$1",[o.id])).n,2);
  await one("select brand_end_subscription($1,$2)",[o.id,sub]);
  await one("select brand_bind_subscription($1,$2,$3,$4)",[o.id,"cs_"+o.id,sub,customer]);
  assert.equal((await one("select subscription_ended from brand_checkout_orders where id=$1",[o.id])).subscription_ended,true);
  await assert.rejects(membershipOrder(a,"monthly"),/existing business membership/);
  await one("select brand_hold_payment('evt_next_refund','pi_in_next','charge.refunded')");
  assert.equal((await one("select state from brand_entitlements where invoice_id='in_next'")).state,"on_hold");
  assert.equal((await one("select state from brand_entitlements where invoice_id='in_prior'")).state,"active");
  assert.notEqual((await membershipOrder(a,"yearly")).id,o.id);
});

test("annual payments grant only the current month and held or future credits cannot be spent", async () => {
  const a=await account(),o=await membershipOrder(a,"yearly");
  const values=[o.id,'in_annual','sub_'+o.id,'pi_annual','cus_annual'];
  await one("select brand_confirm_invoice($1,$2,$3,$4,$5,99000,now()-interval '2 months 1 day',now()+interval '9 months')",values);
  const {id} = await one("select id from brand_entitlements where invoice_id='in_annual'");
  const {job}=await reserve(a,"annual-reservation",{credits:12});
  let row=await one("select generation,research,credit_period_start>now()-interval '1 month' current from brand_entitlements where id=$1",[id]);
  assert.deepEqual(row,{generation:138,research:100,current:true});
  await one("select brand_sync_allowances($1,false)",[a.user]);
  assert.equal((await one("select generation from brand_entitlements where id=$1",[id])).generation,138);
  // A delayed settlement from the previous month cannot increase this month's balance.
  await db.query("update brand_credit_ledger set created_at=now()-interval '2 months' where job_id=$1",[job.id]);
  await settle(job.id,"failed",0);
  assert.equal((await one("select generation from brand_entitlements where id=$1",[id])).generation,138);
  await one("select brand_hold_payment('evt_annual','pi_annual','charge.refunded')");
  await assert.rejects(reserve(a,"held-annual"),/qualifying|credits/i);
  await one("select brand_review_payment($1,$2,1,49500,'operator','review')",[id,randomUUID()]);
  assert.equal((await one("select generation from brand_entitlements where id=$1",[id])).generation,75);
  await db.query("update brand_entitlements set credit_refresh_at=now()-interval '1 second' where id=$1",[id]);
  await one("select brand_sync_allowances($1,false)",[a.user]);
  assert.deepEqual(await one("select generation,research from brand_entitlements where id=$1",[id]),{generation:75,research:50});
  const b=await account(),next=await membershipOrder(b,"monthly");
  await one("select brand_confirm_invoice($1,'in_future',$2,'pi_future','cus_future',9900,now()+interval '1 day',now()+interval '30 days')",[next.id,"sub_"+next.id]);
  await assert.rejects(reserve(b,"before-paid-period"),/qualifying|credits/i);
  assert.equal((await one("select has_function_privilege('authenticated','public.brand_sync_allowances(uuid,boolean)','execute') allowed")).allowed,false);
});

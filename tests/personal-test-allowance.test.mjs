import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { summarizeBalances } from "../src/lib/platform/balance.ts";
import { plans } from "../src/lib/platform/plans.ts";
import { alice, bob, schema } from "./platform-fixture.mjs";

test("a verified tester gets one complimentary Premium allowance each month, with normal reservation limits", async () => {
  const db = new PGlite();
  const premium = plans.find(plan => plan.id === "premium");
  const sync = id => db.query("select wearit_sync_credits($1, 3)", [id]);
  const balances = async id => (await db.query(
    "select * from credit_balances where user_id = $1", [id],
  )).rows;
  const reserve = async (key, kind, cap = 1000000) => (await db.query(
    "select wearit_reserve($1, $2, $3, 1000, $4, $4, 3, false) as tx",
    [alice, key, kind, cap],
  )).rows[0].tx;
  const setTestAccess = flag => db.query(
    "update auth.users set raw_app_meta_data = jsonb_build_object('wearbrief_test_access', $2::boolean) where id = $1",
    [alice, flag],
  );
  try {
    await db.exec(schema);
    await db.query(`
      insert into auth.users(id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
      values ($1, 'tester@example.com', now(), '{"wearbrief_test_access":true}', '{}'),
             ($2, 'customer@example.com', now(), '{}', '{"wearbrief_test_access":true}')
    `, [alice, bob]);
    await db.query(`
      insert into credit_balances(user_id, source_key, plan, tryon_quota, expires_at)
      values ($1, 'paid-pack', 'style_pass', 5, now() + interval '10 minutes'),
             ($1, 'staff-test:' || to_char(now() - interval '1 month', 'YYYY-MM'),
              'premium', 60, date_trunc('month', now()))
    `, [alice]);
    await db.exec("set role service_role");
    await sync(bob);
    assert.equal((await balances(bob)).some(row => row.plan === "premium"), false);

    await sync(alice);
    await sync(alice);
    const active = (await balances(alice)).filter(row => row.plan === "premium" && row.expires_at > new Date());
    assert.equal(active.length, 1);
    assert.equal(active[0].search_quota, premium.search);
    assert.equal(active[0].tryon_quota, premium.tryon);
    assert.equal(active[0].payment_id, null);
    assert.equal(summarizeBalances(await balances(alice)).tryon, premium.tryon);
    const expiry = active[0].expires_at;
    assert.equal(expiry.getUTCDate(), 1);
    assert.equal(expiry.getUTCHours(), 0);

    await assert.rejects(reserve("blocked-by-global-budget", "tryon", 1), /Provider limit/);
    const fit = await reserve("fit-1", "tryon");
    assert.equal((await reserve("fit-1", "tryon")).id, fit.id);
    await sync(alice);
    assert.equal((await balances(alice)).find(row => row.id === active[0].id).used_tryon, 1);
    await reserve("fit-2", "tryon");
    await assert.rejects(reserve("fit-3", "tryon"), /Provider limit/);
    await db.query("select wearit_settle($1, $2, 'released')", [alice, fit.id]);
    assert.equal(summarizeBalances(await balances(alice)).tryon, premium.tryon - 1);

    await db.query("update credit_balances set used_search = search_quota where id = $1", [active[0].id]);
    await assert.rejects(reserve("empty-test-allowance", "search"), /test allowance exhausted/);
    assert.equal(summarizeBalances(await balances(alice)).search, 0);
    await db.exec("reset role");
    await setTestAccess(false);
    await sync(alice);
    const revoked = await balances(alice);
    assert.equal(Number(revoked.find(row => row.id === active[0].id).entitled_ratio), 0);
    assert.equal(summarizeBalances(revoked).tryon, 5);
    await setTestAccess(true);
    await sync(alice);
    assert.equal(summarizeBalances(await balances(alice)).search, 0);
    assert.equal((await balances(alice)).find(row => row.source_key === "paid-pack").used_tryon, 0);
    assert.equal((await db.query("select count(*)::int as n from payment_fulfillments")).rows[0].n, 0);
  } finally {
    await db.close();
  }
});

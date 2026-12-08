import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { schema, seedUsers, alice } from "./platform-fixture.mjs";
import { discoverability } from "../src/lib/seo/environment.ts";
import { entryChannel } from "../src/lib/growth/events.ts";

test("daily visitors deduplicate measured sessions per UTC day and keep empty days", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema);
    await db.exec("set time zone 'Asia/Karachi'");
    const visitor = randomUUID(), second = randomUUID();
    await db.query("insert into growth_visitors (id,landing,cluster,channel) select unnest($1::uuid[]),'/','Home','direct'", [[visitor, second]]);
    for (const [id, daysAgo, hour] of [[visitor, 1, 0], [visitor, 1, 23], [second, 1, 23], [visitor, 2, 23], [visitor, 8, 12]]) {
      await db.query(`insert into growth_sessions (id,visitor_id,landing,cluster,channel,started_at)
        values (gen_random_uuid(),$1,'/','Home','direct',(((now() at time zone 'UTC')::date - $2::int) + make_interval(hours => $3)) at time zone 'UTC')`, [id, daysAgo, hour]);
    }
    const result = await db.query("select visitors::int as count from wearbrief_daily_visitors() order by day desc");
    assert.deepEqual(result.rows.map(row => row.count), [0, 2, 1, 0, 0, 0, 0]);
    const grants = await db.query("select has_function_privilege('authenticated','wearbrief_daily_visitors()','execute') as member, has_function_privilege('anon','wearbrief_daily_visitors()','execute') as guest, has_function_privilege('service_role','wearbrief_daily_visitors()','execute') as server");
    assert.deepEqual(grants.rows[0], { member: false, guest: false, server: true });
  } finally {
    await db.close();
  }
});
test("only an explicitly configured production host allows indexing", () => {
  for (const value of [
    "",
    "http://localhost:3000",
    "https://wearit.test",
    "https://demo.example.com",
    "https://127.0.0.1",
    "https://bad-domain.com/private",
  ])
    assert.equal(
      discoverability(value, "production", "production").indexable,
      false,
    );
  assert.equal(
    discoverability(
      "https://wearit-acceptance-fixture.com",
      "preview",
      "production",
    ).indexable,
    false,
  );
  assert.equal(
    discoverability(
      "https://wearit-acceptance-fixture.com",
      "production",
      "production",
    ).indexable,
    true,
  );
});
test("the production domain moves old, apex and unset production URLs to www", () => {
  const host = "wearit-weld.vercel.app";
  const production = "production";
  const canonical = "https://www.wearbrief.com";
  for (const domain of [host, "wearbrief.com", "www.wearbrief.com"]) {
    for (const configured of ["", "https://" + domain + "/"]) {
      assert.deepEqual(discoverability(configured, production, production, domain), {
        origin: canonical,
        indexable: true,
      });
    }
  }
  for (const stage of ["preview", "development", undefined])
    assert.equal(discoverability("", stage, production, host).indexable, false);
  for (const other of [
    "wearit-git-feature.vercel.app",
    host + ".other.com",
    undefined,
  ])
    assert.equal(
      discoverability("", production, production, other).indexable,
      false,
    );
  assert.equal(
    discoverability("https://shop.wearit.com", production, production, host)
      .origin,
    "https://shop.wearit.com",
  );
  assert.equal(
    discoverability("http://localhost", production, production, host).indexable,
    false,
  );
});
test("entry channels use exact search hosts and query-free classifications", () => {
  assert.equal(
    entryChannel(
      "https://www.google.co.uk/search?q=test",
      false,
      "https://wearit",
    ),
    "organic",
  );
  assert.equal(
    entryChannel("https://bing.com", true, "https://wearit"),
    "campaign",
  );
  assert.equal(
    entryChannel(
      "https://google.com.another-domain.org",
      false,
      "https://wearit",
    ),
    "referral",
  );
  assert.equal(entryChannel("", false, "https://wearit"), "direct");
});
test("growth attribution deduplicates sessions and verified receipts, handles refunds, revocation and role separation", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema);
    await db.exec(seedUsers);
    const visitor = randomUUID(),
      session = randomUUID(),
      second = randomUUID();
    const event = async (s, name, key, page, channel = "organic") =>
      (
        await db.query(
          "select wearit_growth_event($1,$2,$3,$4,$5,$6,$7) as saved",
          [
            visitor,
            s,
            name,
            createHash("sha256").update(key).digest("hex"),
            page,
            "Occasion outfits",
            channel,
          ],
        )
      ).rows[0].saved;
    assert.equal(await event(session, "tool_result", "early", null), false);
    assert.equal(
      await event(session, "landing_visit", "first", "/occasions"),
      true,
    );
    assert.equal(
      await event(session, "landing_visit", "first", "/occasions"),
      false,
    );
    assert.equal(await event(session, "verified_payment", "fake", null), false);
    assert.equal(
      (
        await db.query("select wearit_growth_register($1,$2,'holiday') as ok", [
          visitor,
          alice,
        ])
      ).rows[0].ok,
      true,
    );
    assert.equal(
      (
        await db.query(
          "select referral_source from profiles where user_id=$1",
          [alice],
        )
      ).rows[0].referral_source,
      "holiday",
    );
    await db.query(
      "update auth.users set raw_user_meta_data=jsonb_build_object('wearit_referral','legacy') where id=$1",
      [alice],
    );
    const payment = {
      op: "purchase",
      user: alice,
      id: "invoice-1",
      intent: "intent-1",
      plan: "basic",
      sub: "sub-1",
      amount: 900,
      search: 20,
      tryon: 10,
      start: Math.floor(Date.now() / 1000),
    };
    const billing = (id, type, payload) =>
      db.query("select wearit_billing_event($1,$2,$3,3)", [
        id,
        type,
        JSON.stringify(payload),
      ]);
    await billing("event-1", "invoice.paid", payment);
    await billing("event-2", "invoice.paid", payment);
    await billing("event-3", "charge.refunded", {
      op: "refund",
      intent: "intent-1",
      amount: 200,
      user: alice,
    });
    await event(second, "landing_visit", "return", "/guides", "direct");
    await db.query(
      "insert into growth_search_daily values(current_date,'/occasions',100,8)",
    );
    const report = async () =>
      (await db.query("select wearit_growth_report() as r")).rows[0].r;
    const r = await report(),
      row = r.landings[0];
    assert.deepEqual(
      [r.purchases, r.events.landing_visit, r.returning_customers],
      [1, 2, 1],
    );
    assert.deepEqual(
      [
        row.landing,
        row.sessions,
        row.visitors,
        row.signups,
        row.payers,
        row.net_cents,
        row.impressions,
        row.clicks,
      ],
      ["/occasions", 1, 1, 1, 1, 700, 100, 8],
    );
    await db.exec("set role anon");
    await assert.rejects(
      db.query("select wearit_growth_report()"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select * from growth_sessions"),
      /permission denied/,
    );
    await db.exec("reset role");
    await db.query("delete from growth_visitors where id=$1", [visitor]);
    assert.equal(
      (
        await db.query(
          "select referral_source from profiles where user_id=$1",
          [alice],
        )
      ).rows[0].referral_source,
      null,
    );
    assert.deepEqual(
      (
        await db.query(
          "select raw_user_meta_data from auth.users where id=$1",
          [alice],
        )
      ).rows[0].raw_user_meta_data,
      {},
    );
    await billing("after-withdrawal", "invoice.paid", {
      ...payment,
      id: "invoice-2",
      intent: "intent-2",
    });
    const admin = (await db.query("select wearit_admin_metrics() as m")).rows[0]
      .m;
    assert.equal(admin.referred_paid, 0);
    const erased = await report();
    assert.equal(erased.purchases, 0);
    assert.deepEqual(erased.events, {});
    assert.equal(erased.landings[0].visitors, 0);
    assert.equal(
      (await db.query("select count(*)::int as n from payment_fulfillments"))
        .rows[0].n,
      2,
    );
  } finally {
    await db.close();
  }
});

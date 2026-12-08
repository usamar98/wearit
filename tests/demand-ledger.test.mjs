import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { schema } from "./platform-fixture.mjs";
import { runDemandResearch } from "../src/lib/brands/demand-server.ts";

let db;
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
before(async () => {
  db = new PGlite();
  await db.exec(schema);
});
after(async () => {
  await db?.close();
});
async function account(funded = true) {
  const user = randomUUID();
  await one("insert into auth.users(id) values ($1)", [user]);
  const { wid } = await one("select brand_create_workspace($1,'Radar') wid", [
    user,
  ]);
  if (funded) {
    const { id } = await one(
      "insert into brand_checkout_orders(owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit) values ($1,$2,gen_random_uuid(),'starter','fixture',19900,1,5,1) returning id",
      [user, wid],
    );
    await one("select brand_confirm_payment($1,$2,$3,'fixture',19900,now())", [
      id,
      "cs_" + id,
      "pi_" + id,
    ]);
  }
  return { user, wid };
}
const query = { keyword: "linen dress", language: "en", country: "GB" };

test("merchant research reserves, fetches, persists, replays and holds an interrupted request without a second provider charge", async (t) => {
  const owner = await account();
  const env = {
    NODE_ENV: "development",
    ENABLE_BRAND_DEMAND: "true",
    BRAND_PROVIDER_PAUSED: "false",
    DATAFORSEO_DEMAND_BUDGET_USD: "1",
    DATAFORSEO_DEMAND_PRICING_VERIFIED_AT: new Date().toISOString(),
    DATAFORSEO_LOGIN: "fixture",
    DATAFORSEO_PASSWORD: "fixture",
    VERCEL_ENV: "preview",
    BRAND_DAILY_RESEARCH_JOBS: "10",
    BRAND_MAX_CONCURRENT_JOBS: "2",
    BRAND_DAILY_RESEARCH_USD: "1",
  };
  const old = Object.fromEntries(
    Object.keys(env).map((key) => [key, process.env[key]]),
  );
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  // Minimal PostgREST RPC façade backed by the same Postgres functions as production.
  const rpcDb = {
    rpc: async (name, args) => {
      const sql =
        name === "brand_reserve_demand"
          ? "select brand_reserve_demand($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) result"
          : "select brand_finish_demand($1,$2,$3,$4,$5) result";
      const fields =
        name === "brand_reserve_demand"
          ? [
              "p_workspace",
              "p_user",
              "p_key",
              "p_query",
              "p_estimate",
              "p_ceiling",
              "p_daily_jobs",
              "p_concurrency",
              "p_daily_micros",
              "p_live",
            ]
          : ["p_job", "p_receipt", "p_state", "p_result", "p_actual"];
      assert.ok(["brand_reserve_demand", "brand_finish_demand"].includes(name));
      try {
        return {
          data: (
            await one(
              sql,
              fields.map((k) => args[k]),
            )
          ).result,
          error: null,
        };
      } catch (error) {
        return { data: null, error };
      }
    },
  };
  let paidCalls = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (String(url).endsWith("/locations_and_languages")) {
      return Response.json({
        status_code: 20000,
        tasks: [
          {
            status_code: 20000,
            result: [
              {
                country_iso_code: "GB",
                location_type: "Country",
                location_code: 2826,
                available_languages: [
                  { language_code: "en", available_sources: ["google"] },
                ],
              },
            ],
          },
        ],
      });
    }
    assert.equal(
      String(url),
      "https://api.dataforseo.com/v3/dataforseo_labs/google/keyword_suggestions/live",
    );
    paidCalls++;
    const [data] = JSON.parse(init.body);
    if (data.keyword === "wool coat") throw Error("ambiguous transport");
    return Response.json({
      status_code: 20000,
      tasks_error: 0,
      cost: 0.01212,
      tasks: [
        {
          status_code: 20000,
          cost: 0.01212,
          id: randomUUID(),
          data,
          result: [
            {
              seed_keyword: data.keyword,
              location_code: data.location_code,
              language_code: data.language_code,
              se_type: "google",
              seed_keyword_data: {
                keyword: data.keyword,
                location_code: data.location_code,
                language_code: data.language_code,
                se_type: "google",
                keyword_info: { search_volume: 750, monthly_searches: [] },
              },
              items_count: 0,
              items: [],
            },
          ],
        },
      ],
    });
  });
  const run = (q, key = randomUUID()) =>
    runDemandResearch(rpcDb, owner.wid, owner.user, key, q);
  const first = await run(query);
  assert.equal(first.cached, false);
  assert.equal(first.report.seed.volume, 750);
  assert.deepEqual((await run(query)).report, first.report);
  assert.equal(paidCalls, 1);
  assert.equal(
    (
      await one("select actual_micros from brand_jobs where id=$1", [
        first.report.id,
      ])
    ).actual_micros,
    12120,
  );
  await assert.rejects(
    run({ ...query, language: "fr" }),
    (err) => err.status === 422,
  );
  assert.equal(paidCalls, 1);
  const other = { ...query, keyword: "wool coat" };
  await assert.rejects(run(other), (err) => err.status === 502);
  await assert.rejects(run(other), (err) => err.status === 409);
  assert.equal(paidCalls, 2);
  assert.equal(
    (
      await one("select research from brand_entitlements where owner_id=$1", [
        owner.user,
      ])
    ).research,
    3,
  );
});
async function reserve(account, key = randomUUID(), options = {}) {
  const result = await one(
    "select brand_reserve_demand($1,$2,$3,$4,13320,$5,10,2,100000,$6) r",
    [
      account.wid,
      account.user,
      key,
      JSON.stringify(options.query ?? query),
      options.cap ?? 1000000,
      options.live ?? false,
    ],
  );
  return result.r;
}
const settle = (id, state, actual, receipt = null) =>
  one("select brand_finish_demand($1,$2,$3,$4,$5)", [
    id,
    receipt,
    state,
    JSON.stringify(state === "completed" ? { report: { id } } : {}),
    actual,
  ]);

test("demand measurement uses the consented session, deduplicates its opaque event key and respects erasure", async () => {
  const visitor = randomUUID(),
    session = randomUUID(),
    hash = "e".repeat(64);
  const record = (who) =>
    one("select brand_record_growth($1,$2,'brand_demand_researched',$3) ok", [
      who,
      session,
      hash,
    ]);
  assert.equal((await record(visitor)).ok, false);
  await one(
    "insert into growth_visitors(id,landing,cluster,channel) values($1,'/brands','business','direct')",
    [visitor],
  );
  await one(
    "insert into growth_sessions(id,visitor_id,landing,cluster,channel) values($1,$2,'/brands','business','direct')",
    [session, visitor],
  );
  assert.equal((await record(randomUUID())).ok, false);
  assert.equal((await record(visitor)).ok, true);
  assert.equal((await record(visitor)).ok, false);
  await one("delete from growth_visitors where id=$1", [visitor]);
  assert.equal(
    (
      await one(
        "select count(*)::int n from brand_growth_events where context_hash=$1",
        [hash],
      )
    ).n,
    0,
  );
});

test("coalesces same market requests across workspace writers and preserves immutable key replays after cache expiry", async () => {
  const owner = await account(),
    editor = await account(false);
  await one("insert into brand_members values ($1,$2,'editor')", [
    owner.wid,
    editor.user,
  ]);
  const key = randomUUID(),
    alias = randomUUID(),
    asEditor = { wid: owner.wid, user: editor.user };
  const original = await reserve(owner, key);
  assert.equal(original.fresh, true);
  assert.equal((await reserve(asEditor, alias)).job.id, original.job.id);
  assert.equal((await reserve(owner, key)).fresh, false);
  await assert.rejects(
    reserve(asEditor, alias, { query: { ...query, keyword: "coat" } }),
    /Request key already used/,
  );
  const receipt = randomUUID();
  await settle(original.job.id, "completed", 12120, receipt);
  await assert.rejects(
    settle(original.job.id, "completed", 12120, randomUUID()),
    /Conflicting demand receipt/,
  );
  assert.equal(
    (
      await one("select provider_request_id from brand_jobs where id=$1", [
        original.job.id,
      ])
    ).provider_request_id,
    receipt,
  );
  const shared = await reserve(asEditor, randomUUID(), { cap: 0 });
  assert.equal(shared.job.id, original.job.id);
  assert.equal(
    (
      await one("select research from brand_entitlements where owner_id=$1", [
        owner.user,
      ])
    ).research,
    4,
  );
  await one(
    "update brand_jobs set updated_at=now()-interval '8 days' where id=$1",
    [original.job.id],
  );
  assert.equal((await reserve(asEditor, alias)).job.id, original.job.id);
  assert.equal((await reserve(owner)).fresh, true);
});
test("only workspace writers can claim entries, and live usage cannot draw sandbox balances", async () => {
  const owner = await account(),
    stranger = await account(false);
  const original = await reserve(owner);
  await assert.rejects(
    reserve({ wid: owner.wid, user: stranger.user }),
    /Workspace access denied/,
  );
  await one("insert into brand_members values ($1,$2,'viewer')", [
    owner.wid,
    stranger.user,
  ]);
  await assert.rejects(
    reserve({ wid: owner.wid, user: stranger.user }),
    /Workspace access denied/,
  );
  await assert.rejects(reserve(stranger), /qualifying active brand plan/);
  await assert.rejects(
    reserve(owner, randomUUID(), {
      query: { ...query, keyword: "jeans" },
      live: true,
    }),
    /qualifying active brand plan/,
  );
  await settle(original.job.id, "failed", 0);
  assert.equal(
    (
      await one("select research from brand_entitlements where owner_id=$1", [
        owner.user,
      ])
    ).research,
    5,
  );
  await db.exec("set role authenticated");
  try {
    await assert.rejects(reserve(owner), /permission denied/);
    await assert.rejects(
      one("select * from brand_demand_requests"),
      /permission denied/,
    );
    const rows = await db.query("select id from brand_jobs where id=$1", [
      original.job.id,
    ]);
    assert.deepEqual(rows.rows, []);
  } finally {
    await db.exec("reset role");
  }
});
test("unreconciled receipts stay reserved and concurrent reservations cannot exceed a shared ceiling", async () => {
  const owner = await account(),
    second = await account();
  const { used } = await one(
    "select coalesce(sum(coalesce(actual_micros,estimate_micros)),0)::integer used from brand_jobs where provider='dataforseo' and state<>'failed'",
  );
  const cap = used + 13320;
  const results = await Promise.allSettled([
    reserve(owner, randomUUID(), { cap }),
    reserve(second, randomUUID(), { cap }),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const index = results.findIndex((r) => r.status === "fulfilled"),
    job = results[index].value.job;
  assert.match(results[1 - index].reason.message, /Provider spending ceiling/);
  await settle(job.id, "requires_reconciliation", null);
  const replay = await reserve(index === 0 ? owner : second, randomUUID(), {
    cap,
  });
  assert.equal(replay.fresh, false);
  assert.equal(replay.job.state, "requires_reconciliation");
  assert.equal(replay.job.actual_micros, 13320);
});

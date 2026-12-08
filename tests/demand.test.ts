import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import {
  compareDemandMarkets,
  demandGrowth,
  demandQuerySchema,
  scoreDemandOpportunity,
  type DemandKeyword,
  type DemandReport,
} from "../src/lib/brands/demand";
import {
  demandEstimateMicros,
  DemandProviderError,
  fetchDemandSnapshot,
  parseDemandCatalogue,
} from "../src/lib/brands/demand-provider";
import { demandAvailability } from "../src/lib/brands/demand-server";

const id: string = randomUUID();
const query = demandQuerySchema.parse({
  keyword: "  Wool   Coat ",
  country: "GB",
  language: "en",
});
const credentials = { login: "fixture", password: "fixture" };
const row = {
  se_type: "google",
  keyword: "wool coat",
  location_code: 2826,
  language_code: "en",
  keyword_info: {
    search_volume: 210,
    last_updated_time: "2026-11-08 10:00:00 +00:00",
    monthly_searches: [
      { year: 2026, month: 10, search_volume: 210 },
      { year: 2026, month: 9, search_volume: null },
    ],
  },
  keyword_properties: { keyword_difficulty: 34 },
  search_intent_info: { main_intent: "commercial" },
};
function fixture() {
  const result = {
    se_type: "google",
    seed_keyword: query.keyword,
    seed_keyword_data: structuredClone(row),
    location_code: 2826,
    language_code: "en",
    items_count: 1,
    items: [{ ...row, keyword: "wool coat women" }],
  };
  return {
    status_code: 20000,
    tasks_error: 0,
    cost: 0.01224,
    tasks: [
      {
        id: randomUUID(),
        status_code: 20000,
        cost: 0.01224,
        data: {
          keyword: query.keyword,
          location_code: 2826,
          language_code: "en",
          tag: id,
        },
        result: [result],
      },
    ],
  };
}
test("live client uses one bounded HTTPS task and returns scoped evidence and actual cost", async () => {
  const value = await fetchDemandSnapshot(
    query,
    2826,
    id,
    credentials,
    async (url, init) => {
      assert.equal(
        String(url),
        "https://api.dataforseo.com/v3/dataforseo_labs/google/keyword_suggestions/live",
      );
      assert.equal(init?.redirect, "error");
      assert.deepEqual(JSON.parse(String(init?.body)), [
        {
          keyword: "wool coat",
          location_code: 2826,
          language_code: "en",
          include_seed_keyword: true,
          limit: 10,
          tag: id,
        },
      ]);
      return Response.json(fixture());
    },
  );
  assert.equal(demandEstimateMicros, 13320);
  assert.equal(value.actualMicros, 12240);
  assert.equal(value.report.seed?.updatedAt, "2026-11-08T10:00:00.000Z");
  assert.deepEqual(value.report.seed?.months, [
    { month: "2026-10", volume: 210 },
  ]);
  assert.equal(value.report.related[0].difficulty, 34);
});
test("wrong locale, wrong receipt, top-level failures and transport failures never become usable reports", async () => {
  for (const change of [
    (f: ReturnType<typeof fixture>) => {
      f.tasks[0].result[0].items[0].location_code = 2840;
    },
    (f: ReturnType<typeof fixture>) => {
      f.tasks[0].data.tag = "another-job";
    },
    (f: ReturnType<typeof fixture>) => {
      f.status_code = 50000;
    },
    (f: ReturnType<typeof fixture>) => {
      f.tasks[0].cost = 0;
    },
  ]) {
    const body = fixture();
    change(body);
    await assert.rejects(
      fetchDemandSnapshot(query, 2826, id, credentials, async () =>
        Response.json(body),
      ),
      (e) => e instanceof DemandProviderError && !e.confirmedUnbilled,
    );
  }
  await assert.rejects(
    fetchDemandSnapshot(query, 2826, id, credentials, async () => {
      throw Error("timeout");
    }),
    (e) =>
      e instanceof DemandProviderError &&
      e.actualMicros === null &&
      !e.confirmedUnbilled,
  );
});
test("only a correlated, explicit zero-cost task error permits releasing the reservation", async () => {
  const body = fixture();
  body.tasks[0].status_code = 40501;
  body.tasks_error = 1;
  body.cost = 0;
  body.tasks[0].cost = 0;
  await assert.rejects(
    fetchDemandSnapshot(query, 2826, id, credentials, async () =>
      Response.json(body),
    ),
    (e) => e instanceof DemandProviderError && e.confirmedUnbilled,
  );
  body.tasks[0].data.tag = "wrong-task";
  await assert.rejects(
    fetchDemandSnapshot(query, 2826, id, credentials, async () =>
      Response.json(body),
    ),
    (e) => e instanceof DemandProviderError && !e.confirmedUnbilled,
  );
});
test("country and language pairs require the provider's Google country catalogue", () => {
  const data = {
    status_code: 20000,
    tasks: [
      {
        status_code: 20000,
        result: [
          {
            location_type: "Country",
            country_iso_code: "GB",
            location_code: 2826,
            available_languages: [
              { language_code: "en", available_sources: ["google"] },
              { language_code: "fr", available_sources: ["bing"] },
            ],
          },
          {
            location_type: "City",
            country_iso_code: "US",
            location_code: 999,
            available_languages: [
              { language_code: "en", available_sources: ["google"] },
            ],
          },
        ],
      },
    ],
  };
  assert.deepEqual([...parseDemandCatalogue(data)], [["GB/en", 2826]]);
  data.tasks[0].status_code = 50000;
  assert.throws(() => parseDemandCatalogue(data));
});
const asOf = new Date("2026-12-08T00:00:00Z");
const sample: DemandKeyword = {
  keyword: "wool coat",
  volume: 100,
  intent: "commercial",
  difficulty: null,
  updatedAt: null,
  months: Array.from({ length: 12 }, (_, i) => ({
    month: new Date(Date.UTC(2025, 11 + i, 1)).toISOString().slice(0, 7),
    volume: i < 9 ? 50 : 100,
  })),
};
test("growth needs contiguous closed nonzero-baseline periods; scoring explains missing factors", () => {
  assert.deepEqual(demandGrowth(sample, asOf), {
    percent: 100,
    from: "2026-06",
    through: "2026-11",
  });
  const gap = {
    ...sample,
    months: sample.months.filter((m) => m.month !== "2026-09"),
  };
  assert.equal(demandGrowth(gap, asOf), null);
  assert.equal(
    demandGrowth(
      { ...sample, months: sample.months.map((m) => ({ ...m, volume: 0 })) },
      asOf,
    ),
    null,
  );
  assert.equal(demandGrowth(sample, new Date("2027-06-01Z")), null);
  const context = { keyword: "wool coat", country: "GB", season: "winter" };
  const ranked = scoreDemandOpportunity(gap, context, asOf);
  assert.equal(ranked.factors.find((f) => f.key === "season")?.value, null);
  assert.equal(ranked.factors.find((f) => f.key === "growth")?.value, null);
  assert.equal(
    scoreDemandOpportunity(
      { ...sample, months: [], volume: null, intent: null },
      context,
      asOf,
    ).score,
    null,
  );
  assert.equal(
    scoreDemandOpportunity(sample, context, asOf, {
      growth: 0,
      demand: 0,
      season: 0,
      intent: 0,
    }).score,
    null,
  );
});
test("country comparisons use identical keywords, language, absolute volume and closed month in both snapshots", () => {
  const report: DemandReport = {
    ...query,
    id,
    observedAt: asOf.toISOString(),
    seed: sample,
    source: "DataForSEO Labs",
    related: [],
  };
  const other: DemandReport = {
    ...report,
    country: "AU",
    observedAt: "2026-11-01T00:00:00.000Z",
  };
  assert.deepEqual(compareDemandMarkets(report, other, asOf), {
    month: "2026-10",
    left: 100,
    right: 100,
  });
  assert.equal(
    compareDemandMarkets(report, { ...other, keyword: "coat" }, asOf),
    null,
  );
  assert.equal(
    compareDemandMarkets(report, { ...other, language: "de" }, asOf),
    null,
  );
});
test("funded live research still requires credentials, an explicit feature switch and recent pricing review", () => {
  const env = {
    ENABLE_BRAND_DEMAND: "true",
    DATAFORSEO_DEMAND_BUDGET_USD: "1",
    DATAFORSEO_LOGIN: "fixture",
    DATAFORSEO_PASSWORD: "fixture",
    DATAFORSEO_DEMAND_PRICING_VERIFIED_AT: asOf.toISOString(),
  };
  assert.equal(demandAvailability(env, +asOf).enabled, true);
  assert.equal(
    demandAvailability({ ...env, BRAND_PROVIDER_PAUSED: "true" }, +asOf)
      .enabled,
    false,
  );
  assert.equal(
    demandAvailability({ ...env, DATAFORSEO_DEMAND_BUDGET_USD: "0" }, +asOf)
      .enabled,
    false,
  );
  assert.equal(demandAvailability(env, +asOf + 31 * 86400000).enabled, false);
  assert.equal(demandAvailability(env, +asOf - 1000).enabled, false);
  assert.equal(demandAvailability({}, +asOf).enabled, false);
});

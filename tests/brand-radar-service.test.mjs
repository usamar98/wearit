import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { adminDb } from "../src/lib/platform/server.ts";
import { mutateRadar } from "../src/lib/brands/radar-server.ts";

test("a manual search reserves once, reuses its workspace cache and reconciles uncertain charges", async (t) => {
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SECRET_KEY: "fixture",
    ENABLE_ADRADAR: "true",
    SCRAPECREATORS_API_KEY: "test-only",
    SCRAPECREATORS_MAX_REQUEST_USD: "0.02",
    SCRAPECREATORS_APPLICATION_BUDGET_USD: "5",
    BRAND_PROVIDER_PAUSED: "false",
  });
  const calls = [],
    settled = [],
    jobs = new Map(),
    pages = new Map(),
    w = randomUUID();
  let failure = null,
    available = true;
  t.mock.method(globalThis, "fetch", async (request, init = {}) => {
    const url = new URL(request.url ?? request);
    if (url.hostname === "api.scrapecreators.com") {
      calls.push(url.pathname);
      if (typeof failure === "number")
        return Response.json(
          { success: false, credits_charged: 0 },
          { status: failure },
        );
      if (failure === "uncertain")
        throw new Error("Fixture timeout after submit");
      if (failure === "unbilled")
        return Response.json(
          { success: false, credits_charged: 0 },
          { status: 429 },
        );
      return Response.json({
        success: true,
        credits_charged: 1,
        searchResults: [
          { ad_archive_id: "8", page_name: "Fixture", is_active: true },
        ],
        cursor: "opaque",
      });
    }
    assert.equal(url.hostname, "127.0.0.1");
    const table = url.pathname.split("/").at(-1);
    if (table === "brand_radar_pages") {
      const byKey = url.searchParams.get("request_hash")?.slice(3);
      const page = byKey
        ? Array.from(pages.values()).find((p) => p.hash === byKey)
        : pages.get(url.searchParams.get("id")?.slice(3));
      return Response.json(
        page
          ? [{ id: page.id, filter_hash: page.filter, page: page.page }]
          : [],
      );
    }
    if (table === "brand_ad_references")
      return Response.json([{ id: "reference", ad: { id: "8" } }]);
    const input = JSON.parse(init.body);
    if (table === "brand_reserve_job") {
      if (!available)
        return Response.json(
          { message: "Insufficient brand credits" },
          { status: 400 },
        );
      const existing = jobs.get(input.p_key);
      if (existing) return Response.json({ fresh: false, job: existing });
      const job = { id: randomUUID(), state: "queued", result: {} };
      jobs.set(input.p_key, job);
      return Response.json({ fresh: true, job });
    }
    if (table === "brand_settle_job") {
      const job = [...jobs.values()].find((v) => v.id === input.p_job);
      Object.assign(job, { state: input.p_state, result: input.p_result });
      settled.push(job.state);
    } else if (table === "brand_record_radar_page") {
      pages.set(input.p_id, {
        id: input.p_id,
        hash: input.p_request,
        filter: input.p_hash,
        page: input.p_page,
      });
    } else assert.fail("Unexpected fixture path " + table);
    return new Response(null, { status: 204 });
  });
  const ctx = {
    workspace: { id: w },
    role: "owner",
    db: adminDb(),
    user: { id: randomUUID() },
  };
  const search = (query, key = randomUUID(), extra = {}) =>
    mutateRadar(ctx, {
      action: "research",
      key,
      input: { mode: "search", query, ...extra },
    });
  const key = randomUUID();
  const first = await search("summer", key);
  assert.equal(first.cached, false);
  assert.equal(calls.length, 1);
  assert.equal(settled[0], "completed");
  assert.equal((await search("summer")).cached, true);
  assert.equal(jobs.size, 1);
  await assert.rejects(
    search("different", randomUUID(), { previous: first.next }),
    /different filters/,
  );
  pages.clear();
  assert.equal((await search("summer", key)).cached, true);
  assert.equal(calls.length, 1);
  available = false;
  await assert.rejects(search("unfunded"), /Insufficient brand credits/);
  assert.equal(calls.length, 1);
  available = true;
  failure = "uncertain";
  const retry = randomUUID();
  await assert.rejects(search("winter", retry), /needs review/);
  await assert.rejects(search("winter", retry), /already been submitted/);
  assert.equal(calls.length, 2);
  assert.equal(settled.at(-1), "requires_reconciliation");
  failure = "unbilled";
  await assert.rejects(search("tops"), /credit was released/);
  assert.equal(settled.at(-1), "failed");
  await assert.rejects(
    mutateRadar(
      { ...ctx, role: "viewer" },
      {
        action: "research",
        key: randomUUID(),
        input: { mode: "search", query: "example" },
      },
    ),
    /owner or editor/,
  );
  assert.equal(calls.length, 3);
  for (const [status, message, mapped] of [
    [401, "permissions check", 503],
    [402, "insufficient provider credits", 503],
    [429, "request limit", 429],
    [503, "temporarily unavailable", 503],
  ]) {
    failure = status;
    await assert.rejects(
      search("fabric-" + status),
      (error) =>
        error.status === mapped &&
        error.message.includes(message) &&
        error.message.includes("credit was released"),
    );
    assert.equal(settled.at(-1), "failed");
  }
});

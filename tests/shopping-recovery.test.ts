import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getSearch,
  ReleasedSearchError,
  startSearch,
} from "../src/lib/shopping/jobs";

test("confirmed shopping failures release the original reservation once and ambiguous submissions stay held", async (t) => {
  const vars = {
    NEXT_PUBLIC_SUPABASE_URL: "https://database.fixture.test",
    SUPABASE_SECRET_KEY: "fixture-only",
    SHOPPING_PROVIDER: "dataforseo",
    DATAFORSEO_LOGIN: "fixture",
    DATAFORSEO_PASSWORD: "fixture",
    SHOPPING_REQUEST_MAX_USD: "0.01",
    DAILY_API_BUDGET_USD: "1",
  };
  const previous = Object.fromEntries(
    Object.keys(vars).map((k) => [k, process.env[k]]),
  );
  Object.assign(process.env, vars);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  let job: Record<string, unknown> | null = null,
    uncertain = false,
    submissions = 0;
  const settlements: Record<string, unknown>[] = [];
  const id = crypto.randomUUID(),
    hold = crypto.randomUUID(),
    user = crypto.randomUUID(),
    task = crypto.randomUUID();
  t.mock.method(
    globalThis,
    "fetch",
    async (raw: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(raw)),
        method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      if (url.hostname === "api.dataforseo.com") {
        if (url.pathname.endsWith("/task_post")) {
          submissions++;
          if (uncertain) throw new TypeError("transport interrupted");
          return Response.json({
            status_code: 20000,
            tasks: [{ status_code: 20100, id: task }],
          });
        }
        return Response.json({
          status_code: 20000,
          tasks: [{ id: task, status_code: 40103 }],
        });
      }
      assert.equal(url.hostname, "database.fixture.test");
      if (url.pathname.endsWith("/rpc/wearit_reserve"))
        return Response.json({ id: hold, fresh: true, status: "reserved" });
      if (url.pathname.endsWith("/rpc/wearit_settle")) {
        settlements.push(body);
        return Response.json(null);
      }
      if (url.pathname.endsWith("/search_cache")) return Response.json([]);
      assert.ok(url.pathname.endsWith("/search_history"));
      if (method === "POST") {
        job = {
          id,
          status: "starting",
          reservation_id: null,
          settled_at: null,
          task_id: null,
          image_path: null,
          created_at: new Date().toISOString(),
          ...body,
        };
        return Response.json(job, { status: 201 });
      }
      if (method === "PATCH") {
        assert.ok(job);
        Object.assign(job, body);
        return Response.json(
          url.searchParams.get("select") === "id" ? { id } : null,
        );
      }
      return Response.json(job ? [job] : []);
    },
  );
  const input = {
    key: crypto.randomUUID(),
    mode: "text" as const,
    market: "US" as const,
    query: "jacket",
    exact: false,
    offerId: null,
  };
  assert.equal((await startSearch(user, input)).status, "pending");
  await assert.rejects(() => getSearch(user, id), ReleasedSearchError);
  await assert.rejects(() => startSearch(user, input), ReleasedSearchError);
  assert.equal(submissions, 1);
  assert.deepEqual(settlements, [
    { p_user: user, p_id: hold, p_status: "released" },
  ]);
  uncertain = true;
  job = null;
  await assert.rejects(
    () => startSearch(user, { ...input, key: crypto.randomUUID() }),
    /transport interrupted/,
  );
  assert.equal((job as Record<string, unknown> | null)?.status, "review");
  await assert.rejects(
    () => getSearch(user, id),
    (error: Error) =>
      !(error instanceof ReleasedSearchError) &&
      /Contact support/.test(error.message),
  );
  assert.equal(settlements.length, 1);
});

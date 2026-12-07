import assert from "node:assert/strict";
import { createHash, createHmac, generateKeyPairSync, sign } from "node:crypto";
import Module from "node:module";
import test from "node:test";
import sharp from "sharp";
import { require as loadTypeScript } from "tsx/cjs/api";

test("personal jobs reserve once on fal, save private results, and finish legacy jobs on their original provider", async (t) => {
  // Next replaces this build-time marker with an empty module on the server.
  const originalLoad = Module._load;
  const marker = t.mock.method(Module, "_load", function (name, ...args) {
    return name === "server-only" ? {} : originalLoad.call(this, name, ...args);
  });
  const { startJob, refreshJob } = loadTypeScript(
    "../src/lib/wardrobe/jobs.ts",
    import.meta.url,
  );
  const { POST: callback } = loadTypeScript(
    "../src/app/api/try-on/callback/[id]/route.ts",
    import.meta.url,
  );
  marker.mock.restore();

  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SECRET_KEY: "test-db-key",
    DAILY_API_BUDGET_USD: "10",
    FASHN_API_KEY: "old-direct-key",
    CRON_SECRET: "local-callback-test-secret",
    NEXT_PUBLIC_APP_URL: "https://wearbrief.test",
  });
  delete process.env.FASHN_TRYON_COST_USD;
  delete process.env.FAL_KEY;
  const jpeg = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "#bbb" },
  }).jpeg().toBuffer();
  const owner = crypto.randomUUID();
  const input = {
    id: crypto.randomUUID(),
    portraitId: crypto.randomUUID(),
    garmentId: crypto.randomUUID(),
    category: "tops",
    consent: true,
  };
  let requestId = crypto.randomUUID();
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  let callbackUrl, loseSubmitResponse = false;
  const jobs = new Map(), results = new Map();
  const reservations = [], settlements = [], uploads = [], providerCalls = [];
  let rejectSubmission = false;
  const empty = () => new Response(null, { status: 204 });
  t.mock.method(globalThis, "fetch", async (request, init = {}) => {
    const url = new URL(request.url ?? request);
    const method = init.method || "GET";
    if (url.href === "https://rest.fal.ai/.well-known/jwks.json")
      return Response.json({ keys: [publicKey.export({ format: "jwk" })] });
    if (url.hostname === "queue.fal.run") {
      assert.equal(new Headers(init.headers).get("authorization"), "Key new-fal-key");
      providerCalls.push(method + " " + url.pathname);
      if (method === "POST") {
        callbackUrl = url.searchParams.get("fal_webhook");
        if (loseSubmitResponse) throw new Error("Fixture disconnected after enqueue");
        if (rejectSubmission)
          return Response.json({ detail: "invalid garment" }, { status: 422 });
        return Response.json({ request_id: requestId });
      }
      if (url.pathname.endsWith("/status"))
        return Response.json({ status: "COMPLETED", request_id: requestId });
      return Response.json({
        images: [{ url: "data:image/jpeg;base64," + jpeg.toString("base64") }],
      });
    }
    if (url.hostname === "api.fashn.ai") {
      assert.equal(method, "GET");
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer old-direct-key");
      providerCalls.push(method + " " + url.pathname);
      return Response.json({ status: "failed" });
    }
    assert.equal(url.hostname, "127.0.0.1");
    if (url.pathname.startsWith("/storage/v1/object/")) {
      assert.ok(url.pathname.includes("/wearit-private/" + owner + "/"));
      if (method === "GET") return new Response(jpeg);
      uploads.push(url.pathname);
      return Response.json({ Key: url.pathname });
    }
    const table = url.pathname.split("/").at(-1);
    const id = url.searchParams.get("id")?.slice(3);
    const data = init.body ? JSON.parse(init.body) : null;
    if (table === "uploaded_images")
      return Response.json([{ id, object_path: owner + "/" + id + ".jpg" }]);
    if (table === "tryon_jobs") {
      if (method === "POST") {
        jobs.set(data.id, {
          ...data, prediction_id: null, status: "created", updated_at: new Date().toISOString(),
        });
        return empty();
      }
      const job = jobs.get(id);
      if (method === "GET") return Response.json(job ? [job] : []);
      Object.assign(job, data);
      return Response.json([{ id }]);
    }
    if (table === "wearit_reserve") {
      reservations.push(data);
      return Response.json({ id: crypto.randomUUID(), fresh: true, status: "reserved" });
    }
    if (table === "tryon_results") {
      if (method === "GET")
        return Response.json(results.has(id) ? [results.get(id)] : []);
      results.set(data.id, data);
      return empty();
    }
    if (table === "wardrobe_finish_job") {
      settlements.push([data.job_id, data.outcome]);
      assert.equal(data.owner_id, owner);
      if (data.outcome === "completed") assert.ok(results.has(data.job_id));
      Object.assign(jobs.get(data.job_id), { status: data.outcome, failure: data.reason });
      return empty();
    }
    assert.fail("Unexpected fixture request " + method + " " + url.pathname);
  });

  await assert.rejects(startJob(owner, input), { status: 503 });
  assert.deepEqual([reservations.length, providerCalls.length], [0, 0]);
  process.env.FAL_KEY = "new-fal-key";
  delete process.env.FASHN_API_KEY;
  await startJob(owner, input);
  await startJob(owner, input);
  assert.deepEqual(reservations.map((r) => [r.p_key, r.p_kind, r.p_cost]), [
    ["tryon:" + input.id, "tryon", 75_000],
  ]);
  assert.equal(jobs.get(input.id).prediction_id, "fal:" + requestId);
  await refreshJob(owner, input.id, true);
  await refreshJob(owner, input.id, true);
  assert.deepEqual(uploads.map((path) => path.split("/wearit-private/")[1]), [
    owner + "/results/" + input.id + ".jpg",
  ]);
  assert.deepEqual(settlements, [[input.id, "completed"]]);
  assert.deepEqual(providerCalls, [
    "POST /fal-ai/fashn/tryon/v1.6",
    "GET /fal-ai/fashn/requests/" + requestId + "/status",
    "GET /fal-ai/fashn/requests/" + requestId,
  ]);

  rejectSubmission = true;
  const rejected = { ...input, id: crypto.randomUUID() };
  await startJob(owner, rejected);
  await startJob(owner, rejected);
  assert.equal(reservations.length, 2);
  assert.equal(providerCalls.length, 4);
  assert.deepEqual(settlements.at(-1), [rejected.id, "failed"]);
  assert.match(jobs.get(rejected.id).failure, /credit was returned/);

  process.env.FASHN_API_KEY = "old-direct-key";
  delete process.env.FAL_KEY;
  const legacyId = crypto.randomUUID();
  jobs.set(legacyId, {
    id: legacyId, user_id: owner, status: "processing", prediction_id: "legacy-task",
    reservation_id: crypto.randomUUID(), updated_at: new Date().toISOString(),
  });
  await refreshJob(owner, legacyId, true);
  assert.equal(providerCalls.at(-1), "GET /v1/status/legacy-task");
  assert.deepEqual(settlements.at(-1), [legacyId, "failed"]);
  assert.equal(reservations.length, 2);

  delete process.env.FASHN_API_KEY;
  const beforeRetirement = providerCalls.length;
  for (const saved of [false, true]) {
    const id = crypto.randomUUID();
    jobs.set(id, {
      ...jobs.get(legacyId), id, status: "processing", prediction_id: crypto.randomUUID(),
    });
    if (saved)
      results.set(id, { id, user_id: owner, object_path: owner + "/results/" + id + ".jpg" });
    await refreshJob(owner, id, true);
    assert.deepEqual(settlements.at(-1), [id, saved ? "completed" : "failed"]);
  }
  assert.equal(providerCalls.length, beforeRetirement);

  await t.test("a signed fal callback recovers an unacknowledged paid job exactly once", async () => {
    process.env.FAL_KEY = "new-fal-key";
    requestId = crypto.randomUUID();
    rejectSubmission = false;
    loseSubmitResponse = true;
    const recovery = { ...input, id: crypto.randomUUID() };
    const before = providerCalls.length;
    await startJob(owner, recovery);
    assert.equal(jobs.get(recovery.id).status, "submitting");
    assert.equal(jobs.get(recovery.id).prediction_id, null);
    assert.ok(callbackUrl);
    const url = new URL(callbackUrl);
    assert.equal(url.pathname, "/api/try-on/callback/" + recovery.id);
    assert.equal(url.searchParams.get("provider"), "fal");
    const body = JSON.stringify({ request_id: requestId, status: "OK", payload: {} });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const hash = createHash("sha256").update(body).digest("hex");
    const signed = Buffer.from([requestId, "account-fixture", timestamp, hash].join("\n"));
    const headers = {
      "x-fal-webhook-request-id": requestId,
      "x-fal-webhook-user-id": "account-fixture",
      "x-fal-webhook-timestamp": timestamp,
      "x-fal-webhook-signature": sign(null, signed, privateKey).toString("hex"),
    };
    const deliver = (location = url, signedHeaders = headers) => callback(
      new Request(location, { method: "POST", headers: signedHeaders, body }),
      { params: Promise.resolve({ id: recovery.id }) },
    );
    const mismatchedKey = new URL(url);
    mismatchedKey.searchParams.delete("provider");
    assert.equal((await deliver(mismatchedKey)).status, 404);
    assert.equal((await deliver(url, {})).status, 403);
    assert.equal(jobs.get(recovery.id).status, "submitting");
    assert.equal((await deliver()).status, 200);
    assert.equal((await deliver()).status, 200);
    assert.equal(jobs.get(recovery.id).prediction_id, "fal:" + requestId);
    assert.ok(results.has(recovery.id));
    assert.deepEqual(settlements.filter(([id]) => id === recovery.id), [
      [recovery.id, "completed"],
    ]);
    assert.deepEqual(providerCalls.slice(before), [
      "POST /fal-ai/fashn/tryon/v1.6",
      "GET /fal-ai/fashn/requests/" + requestId + "/status",
      "GET /fal-ai/fashn/requests/" + requestId,
    ]);
  });

  await t.test("an older signed callback still attaches a bare prediction to its original job", async () => {
    process.env.FASHN_API_KEY = "old-direct-key";
    const id = crypto.randomUUID();
    jobs.set(id, { ...jobs.get(legacyId), id, status: "review", prediction_id: null });
    const key = createHmac("sha256", process.env.CRON_SECRET).update("fashn:" + id).digest("hex");
    const url = "https://wearbrief.test/api/try-on/callback/" + id + "?key=" + key;
    const deliver = (prediction) => callback(
      new Request(url, { method: "POST", body: JSON.stringify({ id: prediction }) }),
      { params: Promise.resolve({ id }) },
    );
    assert.equal((await deliver("older-request")).status, 200);
    assert.equal(jobs.get(id).prediction_id, "older-request");
    assert.equal(providerCalls.at(-1), "GET /v1/status/older-request");
    assert.deepEqual(settlements.at(-1), [id, "failed"]);
    assert.equal((await deliver("different-request")).status, 404);
    assert.equal(jobs.get(id).prediction_id, "older-request");
  });
});

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import { readFitting, submitFitting } from "../src/lib/wardrobe/fal";
import { readFitting as readLegacyFitting } from "../src/lib/wardrobe/fashn";
import {
  supportedThumbnail,
  thumbnailData,
} from "../src/lib/wardrobe/thumbnail";
import {
  decodeResult,
  imageMagic,
  priceSummary,
  safeLink,
  startSchema,
} from "../src/lib/wardrobe/rules";

test("fitting requires explicit permission, a single garment source and a supported category", () => {
  const body = {
    id: crypto.randomUUID(),
    portraitId: crypto.randomUUID(),
    garmentId: crypto.randomUUID(),
    category: "tops",
    consent: true,
  };
  assert.equal(startSchema.safeParse(body).success, true);
  for (const overrides of [
    { consent: false },
    { garmentId: undefined },
    { offerId: crypto.randomUUID() },
    { category: "shoes" },
  ])
    assert.equal(
      startSchema.safeParse({ ...body, ...overrides }).success,
      false,
    );
});
test("images are signature checked, and product links exclude credentials and local addresses", () => {
  assert.equal(imageMagic(Buffer.from("<svg>")), null);
  assert.equal(decodeResult("data:image/jpeg;base64,VGhpcw=="), null);
  assert.ok(decodeResult("data:image/jpeg;base64,/9j/2Q=="));
  assert.deepEqual(
    decodeResult("/9j/2Q=="),
    decodeResult("data:image/jpeg;base64,/9j/2Q=="),
  );
  assert.equal(decodeResult("iVBORw0KGgo="), null);
  assert.equal(decodeResult("/9j/" + "A".repeat(10_000_000)), null);
  for (const url of [
    "file:///x",
    "https://127.0.0.1/p",
    "https://a:pass@store.com/p",
    "javascript:alert(0)",
    "https://[::1]/",
  ])
    assert.equal(safeLink(url), null);
  assert.equal(safeLink("https://store.com/p"), "https://store.com/p");
});
test("outfit totals require complete prices in a single currency", () => {
  const shirt = { title: "Shirt", priceCents: 1535, currency: "USD" };
  assert.equal(priceSummary([shirt, { ...shirt, priceCents: 100 }]), "$16.35");
  assert.equal(priceSummary([shirt, { ...shirt, currency: "CAD" }]), null);
  assert.equal(priceSummary([shirt, { ...shirt, priceCents: null }]), null);
});
test("only trusted shopping image hosts can be imported and redirects cannot be followed", async () => {
  assert.equal(
    supportedThumbnail("https://encrypted-tbn1.gstatic.com/shopping?q=shirt"),
    true,
  );
  assert.equal(
    supportedThumbnail(
      "https://encrypted-tbn1.gstatic.com.invalid/shopping?q=shirt",
    ),
    false,
  );
  assert.equal(
    supportedThumbnail(
      "https://cdn.retailer.com/shirt.jpg",
      "cdn.retailer.com",
    ),
    true,
  );
  const image = await thumbnailData(
    "https://encrypted-tbn1.gstatic.com/shopping?q=shirt",
    "",
    async (_, init) => {
      assert.equal(init?.redirect, "error");
      return new Response(null, {
        status: 302,
        headers: { location: "http://localhost/image" },
      });
    },
  );
  assert.equal(image, null);
});
test("fal receives one private, moderated FASHN try-on and a per-job callback", async () => {
  let calls = 0;
  const callback =
    "https://www.wearbrief.com/api/try-on/callback/test?key=callback-token";
  const outcome = await submitFitting({
    apiKey: "unit-test",
    portrait: "portrait",
    garment: "garment",
    garmentCategory: "one-pieces",
    callback,
    fetcher: async (url, init) => {
      calls++;
      const endpoint = new URL(String(url));
      assert.equal(
        endpoint.origin + endpoint.pathname,
        "https://queue.fal.run/fal-ai/fashn/tryon/v1.6",
      );
      assert.equal(endpoint.searchParams.get("fal_webhook"), callback);
      assert.equal(init?.method, "POST");
      assert.equal(init?.redirect, "error");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("Authorization"), "Key unit-test");
      assert.equal(headers.get("X-Fal-Store-IO"), "0");
      assert.deepEqual(
        JSON.parse(headers.get("X-Fal-Object-Lifecycle-Preference")!),
        {
          expiration_duration_seconds: 3600,
          initial_acl: { default: "hide", rules: [] },
        },
      );
      assert.deepEqual(JSON.parse(String(init?.body)), {
        model_image: "portrait",
        garment_image: "garment",
        category: "one-pieces",
        mode: "balanced",
        garment_photo_type: "auto",
        moderation_level: "conservative",
        enable_safety_checker: true,
        num_samples: 1,
        output_format: "jpeg",
        sync_mode: true,
      });
      return Response.json({ request_id: "prediction-1" });
    },
  });
  assert.deepEqual(outcome, { state: "accepted", id: "prediction-1" });
  assert.equal(calls, 1);
});
test("an interrupted submit stays unconfirmed without a second paid request; a rejected submit can release credits", async () => {
  const input = {
    apiKey: "test",
    portrait: "p",
    garment: "g",
    garmentCategory: "auto" as const,
  };
  let attempts = 0;
  assert.deepEqual(
    await submitFitting({
      ...input,
      fetcher: async () => {
        attempts++;
        throw Error("timeout");
      },
    }),
    { state: "unconfirmed" },
  );
  assert.equal(attempts, 1);
  assert.deepEqual(
    await submitFitting({
      ...input,
      fetcher: async () => new Response(null, { status: 400 }),
    }),
    { state: "declined" },
  );
  assert.deepEqual(
    await submitFitting({
      ...input,
      fetcher: async () => new Response(null, { status: 504 }),
    }),
    { state: "unconfirmed" },
  );
});
test("fal polling reads only the fixed queue URLs and imports an inline JPEG", async () => {
  const image = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "red" },
  }).jpeg().toBuffer();
  const url = "data:image/jpeg;base64," + image.toString("base64");
  const calls: string[] = [];
  const outcome = await readFitting(
    "test",
    "prediction",
    async (target, init) => {
      calls.push(String(target));
      assert.equal(new Headers(init?.headers).get("Authorization"), "Key test");
      assert.equal(init?.redirect, "error");
      return Response.json(
        calls.length === 1
          ? {
              status: "COMPLETED",
              request_id: "prediction",
              response_url: "https://example.com/untrusted",
            }
          : { images: [{ url }] },
      );
    },
  );
  assert.deepEqual(calls, [
    "https://queue.fal.run/fal-ai/fashn/requests/prediction/status",
    "https://queue.fal.run/fal-ai/fashn/requests/prediction",
  ]);
  assert.equal(outcome.state, "ready");
  if (outcome.state === "ready")
    assert.equal((await sharp(outcome.image).metadata()).format, "jpeg");
});
test("pending fal fits and transient errors stay open; terminal failures can release their reservation", async () => {
  const statusState = async (status: object) =>
    (await readFitting("test", "prediction", async () =>
      Response.json({ request_id: "prediction", ...status }),
    )).state;
  assert.equal(await statusState({ status: "IN_QUEUE" }), "waiting");
  assert.equal(await statusState({ status: "IN_PROGRESS" }), "waiting");
  assert.equal(
    await statusState({ status: "COMPLETED", error_type: "content_policy_violation" }),
    "failed",
  );
  assert.equal(
    await statusState({ status: "COMPLETED", request_id: "different" }),
    "delayed",
  );
  const resultState = async (result: Response) => {
    const calls: string[] = [];
    const outcome = await readFitting("test", "prediction", async (url) => {
      calls.push(String(url));
      if (calls.length === 1)
        return Response.json({ status: "COMPLETED", request_id: "prediction" });
      return result;
    });
    assert.equal(calls.length, 2);
    return outcome.state;
  };
  for (const status of [401, 429, 503])
    assert.equal(await resultState(new Response(null, { status })), "delayed");
  for (const status of [404, 410])
    assert.equal(await resultState(new Response(null, { status })), "expired");
  assert.equal(await resultState(new Response(null, { status: 422 })), "failed");
  assert.equal(await resultState(new Response(null, { status: 202 })), "waiting");
  for (const url of [
    "https://untrusted.example/portrait.jpg",
    "data:image/jpeg;base64,/9j/2Q==",
  ])
    assert.equal(
      await resultState(Response.json({ images: [{ url }] })),
      "failed",
    );
});
test("legacy polling can still finish in-flight direct FASHN requests", async () => {
  const read = (body: object) =>
    readLegacyFitting("test", "prediction", async (url) => {
      assert.equal(url, "https://api.fashn.ai/v1/status/prediction");
      return Response.json(body);
    });
  assert.equal((await read({ status: "failed" })).state, "failed");
  assert.equal((await read({ status: "in_queue" })).state, "waiting");
  assert.equal(
    (await read({ status: "completed", output: ["<base64>_expired"] })).state,
    "expired",
  );
  assert.equal(
    (
      await read({
        status: "completed",
        output: ["data:image/jpeg;base64,/9j/2Q=="],
      })
    ).state,
    "ready",
  );
  assert.equal(
    (
      await readLegacyFitting(
        "test",
        "prediction",
        async () => new Response(null, { status: 503 }),
      )
    ).state,
    "delayed",
  );
});
test("private SQL and sharing enforce access, free collection quota, duplicate vote suppression, revocation and fitting concurrency", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key)",
    );
    await db.exec(
      await readFile("supabase/migrations/20261206135646_wardrobe.sql", "utf8"),
    );
    const owner = crypto.randomUUID();
    await db.query("insert into auth.users values($1)", [owner]);
    for (let n = 0; n < 3; n++)
      await db.query("select wardrobe_create_collection($1,$2,3)", [
        owner,
        "Look " + n,
      ]);
    await assert.rejects(
      db.query("select wardrobe_create_collection($1,'Fourth',3)", [owner]),
      /collection_limit/,
    );
    const job = () =>
      db.query(
        "insert into tryon_jobs(id,user_id,category) values(gen_random_uuid(),$1,'tops')",
        [owner],
      );
    await job();
    await job();
    await assert.rejects(job(), /active_job_limit/);
    const { rows } = await db.query<{ id: string }>(
      "select wardrobe_publish($1,'token-hash',$2::jsonb,'poll') as id",
      [owner, JSON.stringify([{}, {}])],
    );
    const options = await db.query<{ id: string }>(
      "select id from poll_options where poll_id=$1 order by position",
      [rows[0].id],
    );
    const vote = () =>
      db.query<{ v: boolean }>(
        "select wardrobe_vote('token-hash',$1,'voter','network') as v",
        [options.rows[0].id],
      );
    assert.equal((await vote()).rows[0].v, true);
    assert.equal((await vote()).rows[0].v, false);
    await db.query("update share_links set revoked=true where id=$1", [
      rows[0].id,
    ]);
    await assert.rejects(vote(), /invalid_option/);
    await db.exec("set role authenticated");
    await assert.rejects(
      db.query("select * from uploaded_images"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select * from tryon_results"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select * from share_links"),
      /permission denied/,
    );
    await assert.rejects(
      db.query("select wardrobe_create_collection($1,'Intrusion',100)", [
        owner,
      ]),
      /permission denied/,
    );
    await db.exec("reset role; set role anon");
    await assert.rejects(
      db.query("select * from poll_votes"),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});

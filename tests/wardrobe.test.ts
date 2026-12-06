import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { readFitting, submitFitting } from "../src/lib/wardrobe/fashn";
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
test("FASHN submission uses the documented endpoint, moderation, one sample, and private output", async () => {
  let calls = 0;
  const outcome = await submitFitting({
    apiKey: "unit-test",
    portrait: "portrait",
    garment: "garment",
    garmentCategory: "one-pieces",
    fetcher: async (url, init) => {
      calls++;
      assert.equal(String(url), "https://api.fashn.ai/v1/run");
      const body = JSON.parse(String(init?.body));
      assert.equal(body.model_name, "tryon-v1.6");
      assert.equal(body.inputs.moderation_level, "conservative");
      assert.equal(body.inputs.category, "one-pieces");
      assert.equal(body.inputs.num_samples, 1);
      assert.equal(body.inputs.return_base64, true);
      return Response.json({ id: "prediction-1", error: null });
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
test("polling separates provider failure, delayed lookup, expired output, and successful image", async () => {
  const read = (body: object) =>
    readFitting("test", "prediction", async (url) => {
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
      await readFitting(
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

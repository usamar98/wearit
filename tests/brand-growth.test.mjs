import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { schema } from "./platform-fixture.mjs";
import {
  brandPublicPages,
  brandResourcePages,
  brandPublicPaths,
  brandMetadata,
} from "../src/lib/brands/marketing.ts";

test("the public brand index contains only authored pages, working image files and valid related links", () => {
  assert.equal(brandPublicPaths.length, 26);
  assert.ok(!brandPublicPaths.includes("/brands/demo"));
  assert.ok(brandPublicPaths.includes("/brands/tools/product-photo-cleanup"));
  assert.ok(brandPublicPaths.includes("/adradar"));
  assert.equal(new Set(brandPublicPaths).size, brandPublicPaths.length);
  assert.equal(
    new Set(brandPublicPages.map((p) => p.title)).size,
    brandPublicPages.length,
  );
  assert.equal(
    new Set(brandPublicPages.map((p) => p.description)).size,
    brandPublicPages.length,
  );
  for (const page of brandPublicPages) {
    assert.ok(
      existsSync(new URL("../public" + page.image, import.meta.url)),
      page.image,
    );
    assert.equal(
      brandMetadata(page.path).other["wearit-public-page"],
      page.path,
    );
  }
  for (const resource of brandResourcePages)
    assert.ok(brandPublicPaths.includes(resource.related), resource.related);
  assert.equal(brandResourcePages.filter((p) => p.tool).length, 6);
  for (const path of [
    "/brands/dashboard",
    "/brands/billing",
    "/brands/assets",
    "/brands/campaigns",
    "/brands/intelligence/ads",
  ]) {
    assert.equal(brandPublicPaths.includes(path), false);
    assert.equal(brandMetadata(path).robots.index, false);
  }
});
test("business attribution needs a consented session, deduplicates asynchronous events and disappears on withdrawal", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema);
    const query = async (sql, args = []) =>
      Object.values((await db.query(sql, args)).rows[0])[0];
    const visitor = randomUUID(),
      session = randomUUID(),
      other = randomUUID(),
      key = "b".repeat(64);
    const start = (scope = visitor) =>
      query("select brand_record_growth($1,$2,'brand_checkout_started',$3)", [
        scope,
        session,
        key,
      ]);
    const finish = () =>
      query("select brand_complete_growth('brand_checkout_started',$1)", [key]);
    const report = () => query("select brand_growth_report()");
    assert.equal(await start(), false);
    assert.equal(await finish(), false);
    assert.equal(
      await query(
        "select wearit_growth_event($1,$2,'landing_visit',$3,'/brands','Brands · Studio','campaign')",
        [visitor, session, "a".repeat(64)],
      ),
      true,
    );
    assert.equal(await start(other), false);
    assert.equal(await start(), true);
    assert.equal(await start(), false);
    await query(
      "select brand_record_source($1,$2,'newsletter','email','launch','creator')",
      [visitor, session],
    );
    assert.equal(await finish(), true);
    assert.equal(await finish(), false);
    const r = await report();
    assert.equal(r.events.brand_landing_page_viewed, 1);
    assert.equal(r.events.brand_test_purchase_completed, 1);
    assert.deepEqual(r.sources[0], {
      source: "newsletter",
      medium: "email",
      campaign: "launch",
      referral: "creator",
      sessions: 1,
      test_purchases: 1,
      live_purchases: 0,
    });
    const liveKey = "c".repeat(64);
    const recordLive = () => query("select brand_complete_live_purchase($1)", [liveKey]);
    assert.equal(await recordLive(), false);
    await query("select brand_record_growth($1,$2,'brand_checkout_started',$3)", [visitor, session, liveKey]);
    assert.equal(await recordLive(), true);
    assert.equal(await recordLive(), false);
    const counts = (await report()).sources[0];
    assert.equal(counts.test_purchases, 1);
    assert.equal(counts.live_purchases, 1);
    await db.query("delete from growth_visitors where id=$1", [visitor]);
    assert.equal(await finish(), false);
    assert.deepEqual((await report()).sources, []);
    await db.exec("set role authenticated");
    await assert.rejects(start(), /permission denied/);
  } finally {
    await db.close();
  }
});

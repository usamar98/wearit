import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { schema, seedUsers, alice, bob } from "./platform-fixture.mjs";

test("AdRadar preserves merchant edits, isolates workspaces and records idempotent observations", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema + seedUsers);
    const create = async (user) =>
      (
        await db.query(
          "select public.brand_create_workspace($1,'Test studio') as id",
          [user],
        )
      ).rows[0].id;
    const w = await create(alice),
      other = await create(bob);
    const watch = (
      await db.query(
        "insert into public.brand_competitors(workspace_id,name,advertiser_id,category,country) values($1,'Fixture','5','Footwear','US') returning id",
        [w],
      )
    ).rows[0].id;
    const pageId = randomUUID(),
      ad = (id) => ({
        id,
        platform: "meta",
        active: true,
        format: "IMAGE",
        offer: "Free shipping mentioned",
      });
    const record = async (wid, pid, ids, when, watchId) =>
      db.query(
        "select public.brand_record_radar_page($1,$2,'filters','request',$3,$4)",
        [
          wid,
          pid,
          JSON.stringify({
            ads: ids.map(ad),
            companies: [],
            cursor: null,
            retrieved: when,
          }),
          watchId,
        ],
      );
    const now = new Date().toISOString(),
      later = new Date(Date.now() + 1000).toISOString();
    await record(w, pageId, ["1", "2"], now, watch);
    await db.query(
      "update public.brand_ad_references set notes='Keep this',saved=true where external_id='1'",
    );
    await record(w, pageId, ["1", "2"], now, watch);
    await record(w, randomUUID(), ["1", "3"], later, watch);
    const timeline = (
      await db.query(
        "select * from public.brand_competitor_snapshots order by retrieved_at",
      )
    ).rows;
    assert.equal(timeline.length, 2);
    assert.equal(timeline[0].baseline, true);
    assert.deepEqual(timeline[0].new_ids, []);
    assert.deepEqual(timeline[1].new_ids, ["3"]);
    assert.deepEqual(timeline[1].returning_ids, ["1"]);
    assert.deepEqual(timeline[1].new_offers, []);
    assert.equal(
      (
        await db.query(
          "select count(*)::int as n from public.brand_ad_observations",
        )
      ).rows[0].n,
      4,
    );
    const retained = (
      await db.query(
        "select notes,saved from public.brand_ad_references where external_id='1'",
      )
    ).rows[0];
    assert.deepEqual(retained, { notes: "Keep this", saved: true });
    await assert.rejects(
      record(other, randomUUID(), ["1"], now, watch),
      /Unknown competitor/,
    );
    await db.exec("set role authenticated");
    await db.query("select set_config('app_test.uid',$1,false)", [bob]);
    assert.equal(
      (await db.query("select * from public.brand_ad_references")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select * from public.brand_competitor_snapshots")).rows
        .length,
      0,
    );
    await assert.rejects(
      db.query("select * from public.brand_radar_pages"),
      /permission denied/,
    );
    await assert.rejects(
      record(w, randomUUID(), ["9"], now, null),
      /permission denied/,
    );
    await db.query("select set_config('app_test.uid',$1,false)", [alice]);
    assert.equal(
      (await db.query("select * from public.brand_ad_references")).rows.length,
      3,
    );
    await assert.rejects(
      db.query("update public.brand_ad_references set saved=false"),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});

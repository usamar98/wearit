import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { schema, seedUsers, alice, bob } from "./platform-fixture.mjs";

test("first-campaign retries keep one workspace, one merchant product and one draft and require an owned original", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema + seedUsers);
    const key = randomUUID();
    const newWorkspace = async (user, request) =>
      (
        await db.query(
          "select brand_onboard_workspace($1,$2,'Atelier','Boutique','Static ad',false) as id",
          [user, request],
        )
      ).rows[0].id;
    const workspace = await newWorkspace(alice, key);
    assert.equal(await newWorkspace(alice, key), workspace);
    const other = await newWorkspace(bob, key);
    assert.notEqual(workspace, other);
    const asset = randomUUID(),
      product = randomUUID(),
      campaign = randomUUID();
    await db.query(
      "insert into brand_assets(id,workspace_id,kind,name,storage_path,mime,approved) values($1,$2,'product','Linen shirt',$3,'image/webp',true)",
      [asset, workspace, workspace + "/original"],
    );
    const start = (w, u, c = campaign, p = product) =>
      db.query(
        "select brand_start_campaign($1,$2,$3,$4,$5,'Linen shirt',$6) as id",
        [w, u, c, p, asset, JSON.stringify({ outputs: ["Static ad"] })],
      );
    await assert.rejects(start(other, bob), /Choose an original/);
    await assert.rejects(start(workspace, bob), /Workspace access denied/);
    assert.equal((await start(workspace, alice)).rows[0].id, campaign);
    assert.equal((await start(workspace, alice)).rows[0].id, campaign);
    await assert.rejects(
      start(workspace, alice, campaign, randomUUID()),
      /Invalid draft request/,
    );
    assert.deepEqual(
      (
        await db.query(
          "select (select count(*)::int from brand_products) as products,(select count(*)::int from brand_campaigns) as campaigns,(select count(*)::int from brand_jobs) as jobs",
        )
      ).rows[0],
      { products: 1, campaigns: 1, jobs: 0 },
    );
    await db.exec("set role authenticated");
    await assert.rejects(start(workspace, alice), /permission denied/);
  } finally {
    await db.close();
  }
});

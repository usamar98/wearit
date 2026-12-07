import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { schema, seedUsers, alice, bob } from "./platform-fixture.mjs";

test("Merchant assets, kits, products and campaign revisions stay inside their workspace", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema + seedUsers);
    const create = async (owner) =>
      (
        await db.query(
          "select public.brand_create_workspace($1,'Studio') as id",
          [owner],
        )
      ).rows[0].id;
    const w = await create(alice),
      other = await create(bob),
      asset = randomUUID(),
      product = randomUUID(),
      campaign = randomUUID();
    const key = w + "/originals/" + asset + ".webp";
    await db.query(
      "insert into public.brand_assets(id,workspace_id,name,kind,mime,storage_path,approved) values($1,$2,'Reference','product','image/webp',$3,true)",
      [asset, w, key],
    );
    await assert.rejects(
      db.query(
        "insert into public.brand_products(workspace_id,name,asset_id) values($1,'Fixture',$2)",
        [other, asset],
      ),
      /foreign key/,
    );
    await assert.rejects(
      db.query(
        "insert into public.brand_kits(workspace_id,logo_id) values($1,$2)",
        [other, asset],
      ),
      /foreign key/,
    );
    await db.query(
      "insert into public.brand_kits(workspace_id,data) values($1,'{}')",
      [w],
    );
    await db.query(
      "insert into public.brand_products(id,workspace_id,name,asset_id) values($1,$2,'Fixture shirt',$3)",
      [product, w, asset],
    );
    await assert.rejects(
      db.query(
        "insert into public.brand_campaigns(workspace_id,name,product_id,brief) values($1,'Foreign product',$2,'{}')",
        [other, product],
      ),
      /foreign key/,
    );
    await db.query(
      "insert into public.brand_campaigns(id,workspace_id,name,product_id,brief,design,approved) values($1,$2,'Winter',$3,'{}',$4,true)",
      [campaign, w, product, JSON.stringify({ cards: [{ photo: asset }] })],
    );
    assert.equal(
      (
        await db.query("select public.brand_allow_write($1,$2) as can_write", [
          w,
          bob,
        ])
      ).rows[0].can_write,
      false,
    );
    await assert.rejects(
      db.query("select public.brand_detach_asset($1,$2,$3)", [w, asset, bob]),
      /access denied/,
    );
    await db.exec("set role authenticated");
    await db.query("select set_config('app_test.uid',$1,false)", [bob]);
    for (const table of [
      "brand_assets",
      "brand_products",
      "brand_kits",
      "brand_campaigns",
    ]) {
      assert.equal(
        (
          await db.query(
            "select * from public." + table + " where workspace_id=$1",
            [w],
          )
        ).rows.length,
        0,
      );
      await assert.rejects(
        db.query("delete from public." + table + " where workspace_id=$1", [w]),
        /permission denied/,
      );
    }
    await db.exec("reset role");
    assert.equal(
      (
        await db.query("select public.brand_detach_asset($1,$2,$3) as path", [
          w,
          asset,
          alice,
        ])
      ).rows[0].path,
      key,
    );
    assert.equal(
      (
        await db.query("select public.brand_detach_asset($1,$2,$3) as path", [
          w,
          asset,
          alice,
        ])
      ).rows[0].path,
      key,
    );
    assert.deepEqual(
      (
        await db.query(
          "select approved,revision from public.brand_campaigns where id=$1",
          [campaign],
        )
      ).rows[0],
      { approved: false, revision: 1 },
    );
    assert.equal(
      (
        await db.query(
          "select asset_id from public.brand_products where id=$1",
          [product],
        )
      ).rows[0].asset_id,
      null,
    );
  } finally {
    await db.close();
  }
});

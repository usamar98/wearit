import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { alice, schema, seedUsers } from "./platform-fixture.mjs";

test("campaign packages preserve both ad formats, isolate outputs and withdraw affected approvals", async () => {
  const db = new PGlite();
  try {
    const migration = schema.indexOf("-- Keep each editable format");
    assert.ok(migration > 0);
    await db.exec(schema.slice(0, migration) + seedUsers);
    const ws = (await db.query("select brand_create_workspace($1,'Studio') id", [alice])).rows[0].id;
    const [product, campaign, other, original, image, video, foreignVideo, videoSource] = Array.from({ length: 8 }, () => randomUUID());
    async function addAsset(id, kind, belongs) {
      await db.query(
        "insert into brand_assets(id,workspace_id,kind,name,storage_path,mime,approved,metadata) values ($1,$2,$3,$3,$4,$5,true,$6)",
        [id, ws, kind, ws + "/" + id, kind === "video" ? "video/mp4" : "image/jpeg", JSON.stringify({ productId: product, campaignId: belongs })],
      );
    }
    await addAsset(original, "product", null);
    await addAsset(image, "image", campaign);
    await addAsset(video, "video", campaign);
    await addAsset(videoSource, "image", null);
    await db.query("update brand_assets set metadata=metadata || jsonb_build_object('sourceId',$1::text) where id=$2", [videoSource, video]);
    await addAsset(foreignVideo, "video", other);
    await db.query("insert into brand_products(id,workspace_id,name,asset_id) values ($1,$2,'Striped knit',$3)", [product, ws, original]);
    const single = { cards: [{ photo: image }], videoIds: [] };
    await db.query("insert into brand_campaigns(id,workspace_id,product_id,name,brief,design,approved) values ($1,$2,$3,'Spring','{}',$4,true)",
      [campaign, ws, product, JSON.stringify(single)]);
    await db.exec(schema.slice(migration));
    const carousel = { cards: Array.from({ length: 3 }, () => ({ photo: original })), videoIds: [] };
    await db.query("select brand_save_design($1,$2,$3,0,true,$4)", [ws, campaign, alice, JSON.stringify(carousel)]);
    const read = async () => (await db.query("select brand_campaign_package($1,$2) package", [ws, campaign])).rows[0].package;
    let data = await read();
    assert.equal(data.designs.length, 2);
    assert.deepEqual(data.designs.map((v) => [v.kind, v.approved, v.revision]), [["carousel", true, 1], ["image", true, 0]]);
    assert.deepEqual(new Set(data.assets.map((a) => a.id)), new Set([original, image, video, videoSource]));
    assert.equal((await db.query("select brand_campaign_package($1,$2) package", [randomUUID(), campaign])).rows[0].package, null);
    await db.query("select brand_review_output($1,$2,$3,'flag','Color','Incorrect color',null)", [ws, alice, image]);
    data = await read();
    assert.deepEqual(data.designs.map((v) => [v.kind, v.approved]), [["carousel", true], ["image", false]]);
    await db.query("select brand_detach_asset($1,$2,$3)", [ws, image, alice]);
    data = await read();
    assert.equal(data.designs.find((v) => v.kind === "image").design.cards[0].photo, null);
    assert.ok(!data.assets.some((a) => a.id === image));
    await db.exec("set role authenticated");
    await assert.rejects(read(), /permission denied/);
  } finally {
    await db.close();
  }
});

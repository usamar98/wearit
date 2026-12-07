import { randomUUID } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { schema, seedUsers, alice, bob } from "./platform-fixture.mjs";

test("reporting a garment discrepancy withdraws only affected approvals until explicit review", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema + seedUsers);
    const ws = (
      await db.query("select brand_create_workspace($1,'Atelier') as id", [
        alice,
      ])
    ).rows[0].id;
    const product = randomUUID(),
      photo = randomUUID(),
      campaign = randomUUID();
    await db.query(
      "insert into brand_assets(id,workspace_id,kind,name,storage_path,mime,approved) values($1,$2,'image','Jacket',$3,'image/jpeg',true)",
      [photo, ws, ws + "/" + photo],
    );
    await db.query(
      "insert into brand_products(id,workspace_id,name) values($1,$2,'Jacket')",
      [product, ws],
    );
    await db.query(
      "insert into brand_campaigns(id,workspace_id,product_id,name,brief,design,approved) values($1,$2,$3,'Collection','{}',$4,true)",
      [campaign, ws, product, JSON.stringify({ cards: [{ photo }] })],
    );
    const review = async (
      user,
      action,
      category = null,
      note = null,
      id = null,
    ) =>
      (
        await db.query(
          "select brand_review_output($1,$2,$3,$4,$5,$6,$7) as result",
          [ws, user, photo, action, category, note, id],
        )
      ).rows[0].result;
    await assert.rejects(
      review(bob, "flag", "Fabric or texture", "Wrong weave"),
      /Editing access/,
    );
    const open = await review(
      alice,
      "flag",
      "Fabric or texture",
      "Wrong weave",
    );
    assert.equal(open.approved, false);
    assert.equal(open.review.status, "open");
    assert.equal(
      (await review(alice, "flag", "Fabric or texture", "Wrong weave")).review
        .id,
      open.review.id,
    );
    assert.equal(
      (
        await db.query("select approved from brand_campaigns where id=$1", [
          campaign,
        ])
      ).rows[0].approved,
      false,
    );
    await assert.rejects(review(alice, "approve"), /Review the reported/);
    await assert.rejects(
      review(alice, "resolve", null, null, randomUUID()),
      /Review changed/,
    );
    const resolved = await review(alice, "resolve", null, null, open.review.id);
    assert.equal(resolved.review.status, "resolved");
    assert.equal(resolved.approved, true);
    assert.equal(
      (
        await db.query("select approved from brand_campaigns where id=$1", [
          campaign,
        ])
      ).rows[0].approved,
      false,
    );
    await db.exec("set role authenticated");
    await assert.rejects(review(alice, "approve"), /permission denied/);
  } finally {
    await db.close();
  }
});

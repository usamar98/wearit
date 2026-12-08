import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { schema, alice, bob, seedUsers } from "./platform-fixture.mjs";

test("multiple approved ad and carousel variants coexist, retain scoped assets, and invalidate independently", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema + seedUsers);
    const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
    const workspace = (
      await one("select brand_create_workspace($1,'Brand') id", [alice])
    ).id;
    const other = (
      await one("select brand_create_workspace($1,'Other') id", [bob])
    ).id;
    const [product, campaign, primary, secondary, foreign] = Array.from(
      { length: 5 },
      () => randomUUID(),
    );
    for (const [id, ws] of [
      [primary, workspace],
      [secondary, workspace],
      [foreign, other],
    ]) {
      await one(
        "insert into brand_assets(id,workspace_id,kind,name,storage_path,mime,approved) values($1,$2,'image','Knit',$3,'image/jpeg',true)",
        [id, ws, ws + "/" + id],
      );
    }
    await one(
      "insert into brand_products(id,workspace_id,name,asset_id) values($1,$2,'Knit',$3)",
      [product, workspace, primary],
    );
    await one(
      "insert into brand_campaigns(id,workspace_id,product_id,name,brief) values($1,$2,$3,'Drop','{}')",
      [campaign, workspace, product],
    );
    const design = (photo, count = 1) => ({
      cards: Array.from({ length: count }, () => ({ photo })),
      videoIds: [],
    });
    const save = (n, label, rev, art, user = alice, approved = true) =>
      one("select brand_save_design_variant($1,$2,$3,$4,$5,$6,$7,$8) rev", [
        workspace,
        campaign,
        user,
        n,
        label,
        rev,
        approved,
        art,
      ]);
    const load = async () =>
      (
        await one("select brand_campaign_package($1,$2) result", [
          workspace,
          campaign,
        ])
      ).result;
    await one("select brand_save_design($1,$2,$3,0,true,$4)", [
      workspace,
      campaign,
      alice,
      design(primary),
    ]);
    assert.equal((await save(2, "Fabric detail", 0, design(secondary))).rev, 1);
    assert.equal((await save(2, "Fabric detail", 0, design(secondary))).rev, 1);
    await assert.rejects(
      save(2, "Accidental overwrite", 0, design(primary)),
      /Stale/,
    );
    await assert.rejects(
      save(3, "Foreign photo", 0, design(foreign)),
      /Design asset unavailable/,
    );
    await assert.rejects(
      save(3, "Other member", 0, design(primary), bob),
      /Editing access/,
    );
    await assert.rejects(
      save(13, "Beyond limit", 0, design(primary)),
      /Invalid campaign variant/,
    );
    await save(3, "Third headline", 0, design(primary));
    await save(2, "Styled set", 0, design(secondary, 3));
    let record = await load();
    assert.equal(record.supportsVariants, true);
    assert.deepEqual(
      record.designs.map((d) => [d.kind, d.variant, d.approved]),
      [
        ["carousel", 2, true],
        ["image", 1, true],
        ["image", 2, true],
        ["image", 3, true],
      ],
    );
    assert.deepEqual(
      new Set(record.assets.map((a) => a.id)),
      new Set([primary, secondary]),
    );
    await one("update brand_assets set approved=false where id=$1", [
      secondary,
    ]);
    record = await load();
    assert.ok(
      record.designs
        .filter((d) => d.variant === 2)
        .every((d) => !d.approved && d.revision === 2),
    );
    assert.ok(
      record.designs.filter((d) => d.variant !== 2).every((d) => d.approved),
    );
    await assert.rejects(save(2, "Stale edit", 1, design(primary)), /Stale/);
    await one("select brand_detach_asset($1,$2,$3)", [
      workspace,
      secondary,
      alice,
    ]);
    assert.ok(
      (await load()).designs
        .filter((d) => d.variant === 2)
        .every((d) => d.design.cards.every((c) => c.photo === null)),
    );
    assert.equal(
      (
        await one("select brand_campaign_package($1,$2) result", [
          other,
          campaign,
        ])
      ).result,
      null,
    );
  } finally {
    await db.close();
  }
});

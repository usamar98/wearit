import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { schema, seedUsers, alice, bob } from "./platform-fixture.mjs";

test("deleting campaign media clears the matching design layers and preserves editable cards", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema + seedUsers);
    const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
    const { id: workspace } = await one(
      "select brand_create_workspace($1,'Fixture studio') as id",
      [alice],
    );
    const product = randomUUID(),
      campaign = randomUUID(),
      unrelated = randomUUID();
    const logo = randomUUID(),
      video = randomUUID(),
      photo = randomUUID(),
      keptPhoto = randomUUID(),
      keptVideo = randomUUID();
    for (const [id, kind] of [
      [logo, "logo"],
      [video, "video"],
      [photo, "image"],
      [keptPhoto, "image"],
      [keptVideo, "video"],
    ]) {
      await db.query(
        "insert into brand_assets(id,workspace_id,kind,name,storage_path,mime,approved) values($1,$2,$3,$3,$4,$5,true)",
        [
          id,
          workspace,
          kind,
          workspace + "/" + id,
          kind === "video" ? "video/mp4" : "image/webp",
        ],
      );
    }
    await db.query(
      "insert into brand_products(id,workspace_id,name) values($1,$2,'Coat')",
      [product, workspace],
    );
    const original = {
      logo,
      videoIds: [keptVideo, video, video],
      cards: [
        { title: "First", photo },
        { title: "Second", photo: keptPhoto },
        { title: "Third", photo },
      ],
      copy: "Keep this copy",
    };
    const other = {
      logo: null,
      cards: [{ photo: keptPhoto, title: "Other" }],
      videoIds: [keptVideo],
      copy: "Notes about " + video,
    };
    for (const [id, design] of [
      [campaign, original],
      [unrelated, other],
    ])
      await db.query(
        "insert into brand_campaigns(id,workspace_id,product_id,name,brief,design,approved,revision) values($1,$2,$3,'Launch','{}',$4,true,7)",
        [id, workspace, product, JSON.stringify(design)],
      );
    const read = (id) =>
      one("select design,approved,revision from brand_campaigns where id=$1", [
        id,
      ]);
    const detach = (id) =>
      one("select brand_detach_asset($1,$2,$3)", [workspace, id, alice]);
    const save = (design, revision, user = alice, approved = true) =>
      one("select brand_save_design($1,$2,$3,$4,$5,$6) revision", [
        workspace,
        campaign,
        user,
        revision,
        approved,
        JSON.stringify(design),
      ]);
    await db.query(
      "insert into brand_members(workspace_id,user_id,role) values($1,$2,'viewer')",
      [workspace, bob],
    );
    await assert.rejects(save(original, 7, bob), /Editing access/);
    await assert.rejects(
      save({ ...original, logo: keptPhoto }, 7),
      /Design asset unavailable/,
    );
    const { id: another } = await one(
      "select brand_create_workspace($1,'Another studio') id",
      [bob],
    );
    const foreign = randomUUID();
    await db.query(
      "insert into brand_assets(id,workspace_id,kind,name,storage_path,mime,approved) values($1,$2,'image','Other',$3,'image/webp',true)",
      [foreign, another, another + "/" + foreign],
    );
    await assert.rejects(
      save({ ...original, cards: [{ title: "Other", photo: foreign }] }, 7),
      /Design asset unavailable/,
    );
    await db.query("update brand_assets set approved=false where id=$1", [
      video,
    ]);
    await assert.rejects(
      save(original, 7, alice, false),
      /Design asset unavailable/,
    );
    await db.query("update brand_assets set approved=true where id=$1", [
      video,
    ]);
    await detach(video);
    assert.deepEqual(await read(campaign), {
      design: { ...original, videoIds: [keptVideo] },
      approved: false,
      revision: 8,
    });
    await detach(video);
    assert.equal((await read(campaign)).revision, 8);
    await detach(logo);
    await detach(photo);
    const expected = {
      ...original,
      logo: null,
      videoIds: [keptVideo],
      cards: [
        { title: "First", photo: null },
        { title: "Second", photo: keptPhoto },
        { title: "Third", photo: null },
      ],
    };
    assert.deepEqual(await read(campaign), {
      design: expected,
      approved: false,
      revision: 10,
    });
    assert.deepEqual(await read(unrelated), {
      design: other,
      approved: true,
      revision: 7,
    });
    const fixed = {
      ...expected,
      cards: expected.cards.map((card) => ({
        ...card,
        photo: card.photo ?? keptPhoto,
      })),
    };
    await assert.rejects(save(original, 10), /Design asset unavailable/);
    await assert.rejects(save(expected, 10), /Invalid design references/);
    await assert.rejects(save(fixed, 7), /Stale campaign revision/);
    assert.deepEqual(await save(fixed, 10), { revision: 11 });
    assert.deepEqual(await read(campaign), {
      design: fixed,
      approved: true,
      revision: 11,
    });
    await db.exec("set role authenticated");
    await assert.rejects(save(fixed, 11), /permission denied/);
  } finally {
    await db.close();
  }
});

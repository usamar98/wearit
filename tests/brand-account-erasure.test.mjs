import assert from "node:assert/strict";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { schema, seedUsers, alice, bob } from "./platform-fixture.mjs";

test("verified merchant exits create one private review while a personal exit prevents new business references", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema + seedUsers);
    const {
      rows: [workspace],
    } = await db.query("select brand_create_workspace($1,'Atelier') as id", [
      alice,
    ]);
    const plan = async (user) =>
      (await db.query("select brand_plan_account_exit($1) as decision", [user]))
        .rows[0].decision;
    const merchant = await plan(alice);
    assert.equal(merchant.strategy, "review");
    assert.deepEqual(await plan(alice), merchant);
    await db.query(
      "update brand_account_closures set status='in_review' where id=$1",
      [merchant.id],
    );
    assert.deepEqual(await plan(alice), merchant);
    assert.equal(
      (
        await db.query("select owner_id from brand_workspaces where id=$1", [
          workspace.id,
        ])
      ).rows[0].owner_id,
      alice,
    );
    const personal = await plan(bob);
    assert.equal(personal.strategy, "consumer");
    assert.deepEqual(await plan(bob), personal);
    await assert.rejects(
      db.query("insert into brand_members values ($1,$2,'viewer')", [
        workspace.id,
        bob,
      ]),
      /Account deletion is in progress/,
    );
    await db.exec("set role authenticated");
    await db.query("select set_config('app_test.uid',$1,false)", [alice]);
    assert.deepEqual(
      (await db.query("select id,status from brand_account_closures")).rows,
      [{ id: merchant.id, status: "in_review" }],
    );
    await assert.rejects(plan(bob), /permission denied/);
    await db.exec("reset role");
    await db.query("delete from auth.users where id=$1", [bob]);
    const closed = (
      await db.query(
        "select user_id,status,completed_at from brand_account_closures where id=$1",
        [personal.id],
      )
    ).rows[0];
    assert.equal(closed.user_id, null);
    assert.equal(closed.status, "completed");
    assert.ok(closed.completed_at);
  } finally {
    await db.close();
  }
});

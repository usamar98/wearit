import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { alice, bob, schema, seedUsers } from "./platform-fixture.mjs";

test("fittings and real ledger entries settle together across failure, replay and interruption", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema);
    await db.exec(seedUsers);
    await db.query(
      "insert into credit_balances(user_id,source_key,plan,tryon_quota) values($1,'test-pack','style_pass',4)",
      [alice],
    );
    async function begin(status, attachReceipt = true) {
      const id = crypto.randomUUID();
      const result = await db.query(
        "select wearit_reserve($1,$2,'tryon',1000,1000000,1000000,3,false)->>'id' as id",
        [alice, "tryon:" + id],
      );
      const receipt = result.rows[0].id;
      await db.query(
        "insert into tryon_jobs(id,user_id,status,category,reservation_id,updated_at) values ($1,$2,$3,'tops',$4,now()-interval '11 minutes')",
        [id, alice, status, attachReceipt ? receipt : null],
      );
      return { id, receipt };
    }
    const finish = (user, id, outcome) =>
      db.query("select wardrobe_finish_job($1,$2,$3,'Test outcome')", [
        user,
        id,
        outcome,
      ]);
    const receiptState = async (id) =>
      (
        await db.query("select status from credit_transactions where id=$1", [
          id,
        ])
      ).rows[0].status;
    const failed = await begin("processing");
    await finish(bob, failed.id, "failed");
    assert.equal(await receiptState(failed.receipt), "reserved");
    await finish(alice, failed.id, "failed");
    await finish(alice, failed.id, "failed");
    assert.equal(await receiptState(failed.receipt), "released");
    const interrupted = await begin("created", false);
    await finish(alice, interrupted.id, "abandoned");
    assert.equal(await receiptState(interrupted.receipt), "released");
    const ready = await begin("processing");
    await assert.rejects(
      finish(alice, ready.id, "completed"),
      /missing_result/,
    );
    assert.equal(await receiptState(ready.receipt), "reserved");
    await db.query(
      "insert into tryon_results(id,user_id,object_path) values($1,$2,$3)",
      [ready.id, alice, alice + "/results/" + ready.id + ".jpg"],
    );
    await finish(alice, ready.id, "completed");
    await finish(alice, ready.id, "failed");
    assert.equal(await receiptState(ready.receipt), "committed");
    const job = await db.query("select status from tryon_jobs where id=$1", [
      ready.id,
    ]);
    assert.equal(job.rows[0].status, "completed");
    const balance = await db.query(
      "select used_tryon from credit_balances where user_id=$1 and source_key='test-pack'",
      [alice],
    );
    assert.equal(balance.rows[0].used_tryon, 1);
  } finally {
    await db.close();
  }
});

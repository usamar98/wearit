import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { alice, bob, schema, seedUsers } from "./platform-fixture.mjs";

test("campaign plans require the same workspace product and a writer, and save retries and revisions atomically", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema + seedUsers);
    const create = async (user) => (await db.query("select public.brand_create_workspace($1,'Studio') as id", [user])).rows[0].id;
    const workspace = await create(alice), other = await create(bob);
    const product = randomUUID(), foreign = randomUUID(), campaign = randomUUID(), mutation = randomUUID();
    await db.query("insert into brand_products(id,workspace_id,name) values ($1,$2,'Coat'),($3,$4,'Other coat')", [product,workspace,foreign,other]);
    const save = async (user, w, p, revision, key) => (await db.query(
      "select public.brand_save_campaign_plan($1,$2,$3,$4,'Launch',$5,$6,$7,$8) as revision",
      [w,user,campaign,p,JSON.stringify({objective:"Product sales"}),JSON.stringify({version:1,approvedAt:"2026-01-01"}),revision,key],
    )).rows[0].revision;
    assert.equal(await save(bob,workspace,product,-1,mutation),null);
    assert.equal(await save(alice,workspace,foreign,-1,mutation),null);
    assert.equal(await save(alice,workspace,product,-1,mutation),1);
    assert.equal(await save(alice,workspace,product,-1,mutation),1);
    assert.equal(await save(bob,other,foreign,-1,mutation),null);
    assert.equal(await save(alice,workspace,product,0,randomUUID()),null);
    assert.equal(await save(alice,workspace,product,1,randomUUID()),2);
    await db.query("insert into brand_members(workspace_id,user_id,role) values($1,$2,'viewer')", [workspace,bob]);
    assert.equal(await save(bob,workspace,product,2,randomUUID()),null);
    assert.equal((await db.query("select public.brand_campaign_package($1,$2) as package", [other,campaign])).rows[0].package,null);
    assert.equal((await db.query("select public.brand_campaign_package($1,$2) as package", [workspace,campaign])).rows[0].package.planner.version,1);
    assert.equal((await db.query("select has_function_privilege('authenticated','public.brand_save_campaign_plan(uuid,uuid,uuid,uuid,text,jsonb,jsonb,integer,uuid)','EXECUTE') as allowed")).rows[0].allowed,false);
  } finally {
    await db.close();
  }
});

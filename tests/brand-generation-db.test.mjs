import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { schema, seedUsers, alice } from "./platform-fixture.mjs";

test("only registered cutout jobs can publish private PNG assets, and every result starts unapproved",async()=>{
  const db=new PGlite();
  try{
    await db.exec(schema+seedUsers);
    const workspace=(await db.query("select brand_create_workspace($1,'Image utilities') id",[alice])).rows[0].id;
    for(const operation of ["background-remove","image-upscale"]){
      const id=randomUUID(),path=workspace+"/generated/"+id+"/result";
      await db.query("insert into brand_jobs(id,workspace_id,user_id,request_key,operation,provider,kind,credits,estimate_micros,provider_request_id,state) values ($1,$2,$3,$4,$4,'fal','generation',1,18000,$4,'processing')",[id,workspace,alice,operation]);
      await db.query("insert into brand_generation_imports(storage_path,job_id,workspace_id) values($1,$2,$3)",[path,id,workspace]);
      const publish=mime=>db.query("select brand_publish_generation($1,$2,'Knit',$3,'{}')",[id,path,mime]);
      const mime=operation==="background-remove"?"image/png":"image/jpeg";
      await assert.rejects(publish(mime==="image/png"?"image/jpeg":"image/png"),/Unregistered generation output/);
      await publish(mime); await publish(mime);
      assert.deepEqual((await db.query("select approved,mime from brand_assets where id=$1",[id])).rows,[{approved:false,mime}]);
    }
  }finally{await db.close();}
});

test("private generation publication settles once and deletion survives delayed workers", async () => {
  const db = new PGlite();
  try {
    await db.exec(schema + seedUsers);
    const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
    const { id: workspace } = await one(
      "select public.brand_create_workspace($1,'Studio') id",
      [alice],
    );
    const id = randomUUID();
    await db.query(
      "insert into brand_jobs(id,workspace_id,user_id,request_key,operation,provider,kind,credits,estimate_micros,provider_request_id,state) values($1,$2,$3,'fixture','product-photography','fal','generation',1,39800,'queued-fixture','processing')",
      [id, workspace, alice],
    );
    const files = ["first", "second", "delayed"].map(
      (s) => workspace + "/generated/" + id + "/" + s + ".jpg",
    );
    for (const key of files)
      await db.query(
        "insert into brand_generation_imports(storage_path,job_id,workspace_id) values($1,$2,$3)",
        [key, id, workspace],
      );
    const publish = async (path) =>
      (
        await one(
          "select brand_publish_generation($1,$2,'Coat','image/jpeg','{}') as job",
          [id, path],
        )
      ).job;
    assert.equal((await publish(files[0])).state, "completed");
    assert.equal((await publish(files[1])).result.assetId, id);
    assert.deepEqual(
      await one("select storage_path,approved from brand_assets where id=$1", [
        id,
      ]),
      { storage_path: files[0], approved: false },
    );
    assert.equal(
      (
        await one(
          "select discard from brand_generation_imports where storage_path=$1",
          [files[1]],
        )
      ).discard,
      true,
    );
    assert.equal(
      (
        await one(
          "select count(*)::int n from brand_generation_imports where storage_path=$1",
          [files[0]],
        )
      ).n,
      0,
    );
    await one("select brand_detach_asset($1,$2,$3)", [workspace, id, alice]);
    const stale = await publish(files[2]);
    assert.equal(stale.result.assetDeleted, true);
    assert.equal(stale.result.assetId, undefined);
    assert.equal(
      (await one("select count(*)::int n from brand_assets where id=$1", [id]))
        .n,
      0,
    );
    assert.equal(
      (
        await one(
          "select discard from brand_generation_imports where storage_path=$1",
          [files[2]],
        )
      ).discard,
      true,
    );
    await db.exec("set role authenticated");
    await assert.rejects(publish(files[2]), /permission denied/);
    await assert.rejects(
      one("select * from brand_generation_imports"),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});

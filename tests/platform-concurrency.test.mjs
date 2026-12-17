import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve, dirname, basename } from "node:path";
import { existsSync } from "node:fs";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { schema, seedUsers, alice } from "./platform-fixture.mjs";
import { assertCampaignSaveDeleteRace } from "./brand-design-race.mjs";

const pgBin = process.env.WEARIT_PG_BIN || "";
const executable = (name) =>
  join(pgBin, name + (process.platform === "win32" ? ".exe" : ""));
async function unusedPort() {
  const server = createServer();
  await new Promise((ok, fail) =>
    server.once("error", fail).listen(0, "127.0.0.1", ok),
  );
  const port = server.address().port;
  await new Promise((ok, fail) => server.close((e) => (e ? fail(e) : ok())));
  return port;
}
test(
  "independent PostgreSQL sessions cannot overdraw a three-credit balance",
  { skip: !pgBin || !existsSync(executable("initdb")), timeout: 120000 },
  async () => {
    const tempRoot = resolve(tmpdir()),
      dir = await mkdtemp(join(tempRoot, "wearit-pg-test-"));
    const data = join(dir, "db"),
      pass = join(dir, "password"),
      log = join(dir, "server.log");
    const password = randomBytes(32).toString("hex"),
      port = await unusedPort();
    const options = {
      windowsHide: true,
      env: {
        ...process.env,
        PGPASSWORD: password,
        PGHOST: "127.0.0.1",
        PGPORT: String(port),
        PGUSER: "wearit_test",
        PGDATABASE: "postgres",
      },
    };
    const command = (bin, args) =>
      new Promise((ok, fail) => {
        const child = spawn(executable(bin), args, {
          ...options,
          stdio: "ignore",
          timeout: 45000,
        });
        child.on("error", fail);
        child.on("exit", (code, signal) =>
          code === 0
            ? ok()
            : fail(new Error(`${bin} failed: ${code ?? signal}`)),
        );
      });
    let running = false;
    async function query(sql) {
      return new Promise((ok, fail) => {
        const child = spawn(
          executable("psql"),
          ["-X", "-qAt", "-v", "ON_ERROR_STOP=1"],
          options,
        );
        let out = "",
          err = "";
        child.stdout.on("data", (x) => (out += x));
        child.stderr.on("data", (x) => (err += x));
        child.stdin.on("error", (error) => {
          // psql may exit on a SQL error before it consumes the entire schema.
          if (!["EPIPE","EOF"].includes(error.code)) fail(error);
        });
        child.on("error", fail);
        child.on("close", (code) =>
          code === 0 ? ok(out.trim()) : fail(new Error(err)),
        );
        child.stdin.end(sql);
      });
    }
    try {
      await writeFile(pass, password + "\n", { mode: 0o600 });
      await command("initdb", [
        "-D",
        data,
        "-U",
        "wearit_test",
        "--pwfile=" + pass,
        "--auth=scram-sha-256",
        "--encoding=UTF8",
        "--locale=C",
      ]);
      await command("pg_ctl", [
        "-D",
        data,
        "-l",
        log,
        "-o",
        `-p ${port} -h 127.0.0.1`,
        "-w",
        "start",
      ]).catch(async (e) => {
        throw new Error(
          e.message + " " + (await readFile(log, "utf8").catch(() => "")),
        );
      });
      running = true;
      await query(schema + seedUsers);
      // Race different requests on the same paid pass using independent sessions.
      const lookPass=await query(`insert into outfit_passes(user_id,customer,id,looks,live,status)
        values ('${alice}','cus_outfit',gen_random_uuid(),'[{}, {}, {}]',false,'paid') returning id`);
      const claim=()=>query(`begin;select outfit_preview_claim('${alice}','${lookPass}',gen_random_uuid(),'dress');select pg_sleep(.04);commit;`);
      const previews=await Promise.all(Array.from({length:5},claim));
      assert.equal(previews.filter(value=>value==="t").length,2,"A pass can only reserve two previews");
      const spend=await Promise.all(Array.from({length:5},(_,i)=>
        query(`begin;select outfit_reserve('visitor-${i}',0.075,0.15,10);select pg_sleep(.04);commit;`)));
      assert.equal(spend.filter(value=>value==="t").length,2,"Parallel reservations must respect the global dollar limit");
      const attempts = await Promise.allSettled(
        Array.from({ length: 9 }, (_, i) =>
          query(
            `begin;select wearit_reserve('${alice}','simultaneous-${i}','search',1000,100000,100000,3,false);select pg_sleep(.12);commit;`,
          ),
        ),
      );
      assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 3);
      for (const a of attempts.filter((a) => a.status === "rejected"))
        assert.match(a.reason.message, /insufficient credits/);
      assert.equal(
        await query(
          `select used_search from credit_balances where user_id='${alice}' and source_key='signup'`,
        ),
        "3",
      );
      // Each request uses its own connection. Hold the SQL transaction open to
      // overlap competing global spend reservations and duplicate-key retries.
      const workspace=await query(`select brand_create_workspace('${alice}','Concurrent brand')`);
      const order=await query(`insert into brand_checkout_orders(owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit)
        values('${alice}','${workspace}',gen_random_uuid(),'starter','price_fixture',19900,3,100,1) returning id`);
      await query(`select brand_confirm_payment('${order}','cs_fixture','pi_fixture','cus_fixture',19900,now())`);
      const brandReserve=(key)=>query(`begin;select brand_reserve_job('${workspace}','${alice}','${key}','image','fal','generation',1,50000,'{}',
        'starter',25000000,100,10,1000000,33000000,now(),8000000)->>'fresh';select pg_sleep(.04);commit;`);
      const duplicate=await Promise.all(Array.from({length:4},()=>brandReserve("same")));
      assert.equal(duplicate.filter(value=>value==="true").length,1);
      const others=await Promise.allSettled(Array.from({length:6},(_,i)=>brandReserve("other-"+i)));
      assert.equal(others.filter(result=>result.status==="fulfilled").length,2);
      assert.match(others.find(result=>result.status==="rejected").reason.message,/Insufficient brand credits/);
      assert.equal(await query(`select generation from brand_entitlements where id='${order}'`),"0");
      assert.equal(await query(`select count(*) from brand_credit_ledger where reason='reserve'`),"3");
      await assertCampaignSaveDeleteRace(query,workspace,alice);
      const offers = await Promise.all(Array.from({ length: 6 }, () => query(`
        begin;
        select brand_open_offer_order('${alice}','${workspace}',gen_random_uuid(),'monthly','price_month',9900,150,100,1,false)->>'id';
        select pg_sleep(.05);
        commit;
      `)));
      assert.equal(new Set(offers).size, 1, "Concurrent buyers should resume one checkout");
      const membership = offers[0];
      const paid = `select brand_confirm_invoice('${membership}','in_once','sub_once','pi_once','cus_once',9900,'2027-01-01Z','2027-02-01Z')`;
      await Promise.all(Array.from({ length: 4 }, () => query(`begin;${paid};select pg_sleep(.05);commit;`)));
      assert.equal(await query(`select count(*) from brand_entitlements where order_id='${membership}'`), "1");
      await assert.rejects(query(`select brand_open_offer_order('${alice}','${workspace}',gen_random_uuid(),'yearly','price_year',99000,150,100,1,false)`), /existing business membership/);
    } finally {
      if (running || existsSync(join(data, "postmaster.pid")))
        await command("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
      assert.equal(dirname(resolve(dir)), tempRoot);
      assert.ok(basename(dir).startsWith("wearit-pg-test-"));
      await rm(dir, { recursive: true, force: true });
    }
  },
);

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
    } finally {
      if (running || existsSync(join(data, "postmaster.pid")))
        await command("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
      assert.equal(dirname(resolve(dir)), tempRoot);
      assert.ok(basename(dir).startsWith("wearit-pg-test-"));
      await rm(dir, { recursive: true, force: true });
    }
  },
);

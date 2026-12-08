import { createHash } from "node:crypto";
import { mkdir, open, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const MAX_BUDGET = 2_000_000; // USD in millionths
export const competitors = ["fash.studio", "fashn.ai", "botika.com", "foreplay.co", "adcreative.ai"];
const labs = "/v3/dataforseo_labs/google/";
const labEndpoints = ["ranked_keywords", "relevant_pages", "domain_intersection", "keyword_ideas", "keyword_suggestions", "bulk_keyword_difficulty"];
export const paths = Object.fromEntries(labEndpoints.map((name) => [name, labs + name + "/live"]));
paths.serp = "/v3/serp/google/organic/live/advanced";
paths.page = "/v3/on_page/instant_pages";
paths.locations = "/v3/dataforseo_labs/locations_and_languages";

export function quote(kind, payload) {
  if (kind === "locations") return 0;
  if (kind === "serp") return 2_000;
  if (kind === "page") return 150;
  const quantity = kind === "bulk_keyword_difficulty" ? payload.keywords?.length : payload.limit;
  if (!labEndpoints.includes(kind) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) throw new Error("Invalid research task size.");
  return 12_000 + 120 * quantity;
}

async function readJson(path, fallback) {
  try { return JSON.parse(await readFile(path, "utf8")); }
  catch (error) { if (error.code === "ENOENT") return fallback; throw error; }
}
async function save(path, value) {
  await writeFile(path + ".new", JSON.stringify(value), { mode: 0o600 });
  await rename(path + ".new", path);
}

// One lock covers the lifetime cap across all markets and runs in this private state directory.
export async function withResearchBudget({ directory, budget, auth, fetcher = fetch, today = new Date() }, work) {
  if (!Number.isSafeInteger(budget) || budget < 1 || budget > MAX_BUDGET) throw new Error("Supply an approved cumulative budget between $0.000001 and $2.");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const lockPath = join(directory, "research.lock");
  const lock = await open(lockPath, "wx", 0o600);
  try {
    await lock.writeFile(JSON.stringify({ pid: process.pid, started: today.toISOString() }));
    const ledgerPath = join(directory, "ledger.json");
    const ledger = await readJson(ledgerPath, {});
    const execute = async (kind, payload) => {
      const maxCost = quote(kind, payload);
      const key = createHash("sha256").update(JSON.stringify([kind, payload, today.toISOString().slice(0, 10)])).digest("hex");
      const resultPath = join(directory, key + ".json");
      if (Object.values(ledger).some((entry) => entry.state !== "settled")) throw new Error("A previous reservation requires reconciliation against provider billing.");
      if (ledger[key]) {
        const cached = await readJson(resultPath, null);
        if (!cached) throw new Error("Missing archived response for a settled request.");
        return cached;
      }
      const spent = Object.values(ledger).reduce((sum, row) => sum + row.charged, 0);
      if (spent + maxCost > budget) throw new Error("Cumulative research budget exhausted before dispatch.");
      ledger[key] = { state: "reserved", kind, reserved: maxCost, at: today.toISOString() };
      await save(ledgerPath, ledger);
      const response = await fetcher("https://api.dataforseo.com" + paths[kind], {
        method: kind === "locations" ? "GET" : "POST", redirect: "error",
        headers: { Authorization: "Basic " + auth, "Content-Type": "application/json" },
        body: kind === "locations" ? undefined : JSON.stringify([payload]), signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) throw new Error("DataForSEO HTTP " + response.status + ". Check the reserved task before retrying.");
      const body = await response.json();
      const task = body.tasks?.[0];
      if (body.status_code !== 20000 || body.tasks?.length !== 1 || task?.status_code !== 20000 ||
          !Array.isArray(task.result) || !task.result.length || !Number.isFinite(body.cost) || body.cost < 0) {
        throw new Error("Unexpected DataForSEO result. Check the billing record for the reserved request.");
      }
      const charged = Math.round(body.cost * 1_000_000);
      const record = { kind, payload, retrieved: today.toISOString(), cost: body.cost, task_id: task.id, result: task.result };
      await save(resultPath, record);
      ledger[key] = { ...ledger[key], state: charged > maxCost ? "rate_changed" : "settled", charged, task_id: task.id };
      await save(ledgerPath, ledger);
      if (charged > maxCost) throw new Error("Provider billed above the reviewed quote. Requests have stopped.");
      return record;
    };
    return await work(execute);
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
}

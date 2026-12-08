import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { csv, exactOwnStatus, research, researchPlan } from "../scripts/seo-research.mjs";
import { withResearchBudget } from "../scripts/seo-research-budget.mjs";
import { parseExport, report, week } from "../scripts/seo-search-console-weekly.mjs";

test("private SEO planner bounds all eight endpoint families plus the free location catalogue", () => {
  const plan = researchPlan();
  assert.equal(new Set(plan.map((p) => p.kind)).size, 9);
  assert.equal(Math.round(plan.reduce((s,p) => s+p.max_cost_usd,0)*1e6),314070);
  assert.throws(() => researchPlan("invalid"));
});
test("missing, failed and truncated lookups cannot qualify a ranking gap", () => {
  const payload = { target:"wearbrief.com", filters:["keyword_data.keyword","=","a"] };
  assert.equal(exactOwnStatus({payload, result:[{target:payload.target,total_count:1,items_count:0}]}, "a"),"unknown");
  assert.equal(exactOwnStatus({payload, result:[{target:payload.target,total_count:0,items_count:0}]}, "b"),"unknown");
  assert.equal(exactOwnStatus({payload, result:[{target:payload.target,total_count:0,items_count:0}]}, "a"),"absent_from_provider_index");
});
test("research requires expansion, exact own-index result, competitor organic entry, live SERP and feature match", async () => {
  const seed = "ai fashion photography";
  const data = { keyword:seed, keyword_info:{search_volume:15}, search_intent_info:{main_intent:"commercial"} };
  let ownShows = false;
  const run = async (kind,payload) => {
    let result=[{items:[]}];
    if (kind === "locations") result=[{location_type:"Country",location_name:"United States",location_code:2840,available_languages:[{language_code:"en",available_sources:["google"]}]}];
    if (kind === "ranked_keywords" && payload.target === "fash.studio") result=[{items:[{keyword_data:data,ranked_serp_element:{serp_item:{type:"organic",rank_group:4,url:"https://fash.studio/"}}}]}];
    if (kind === "ranked_keywords" && payload.filters) result=[{target:"wearbrief.com",items_count:0,total_count:0,items:null}];
    if (kind === "keyword_ideas") result=[{items:[data]}];
    if (kind === "bulk_keyword_difficulty") result=[{items:[{keyword:seed,keyword_difficulty:40}]}];
    if (kind === "serp") result=[{items:[{type:"organic",url:ownShows ? "https://www.wearbrief.com/" : "https://fash.studio/"}]}];
    return {kind,payload,result,cost:0,task_id:"fixture-" + kind,retrieved:"fixture"};
  };
  const accepted=await research(run,{market:"US",seed});
  assert.equal(accepted.gaps.length,1);
  assert.equal(accepted.gaps[0].target_path,"/brands/ai-fashion-photography");
  ownShows=true;
  assert.equal((await research(run,{market:"US",seed})).gaps.length,0);
});
test("durable spend reservation deduplicates, denies overspend and blocks after uncertain dispatch", async () => {
  const directory=await mkdtemp(join(tmpdir(),"wb-seo-"));
  let calls=0;
  const settings = {directory,budget:300,auth:"fixture",fetcher:async () => {
    calls++;
    if (calls===2) throw Error("fixture timeout");
    return Response.json({status_code:20000,cost:0.00015,tasks:[{id:"fixture",status_code:20000,result:[{items:[]}]}]});
  }};
  try {
    await withResearchBudget(settings, async (run) => { await run("page",{url:"first"}); await run("page",{url:"first"}); });
    await assert.rejects(withResearchBudget({...settings,budget:150}, (run) => run("page",{url:"second"})),/budget exhausted/);
    assert.equal(calls,1);
    await assert.rejects(withResearchBudget(settings, (run) => run("page",{url:"second"})),/timeout/);
    await assert.rejects(withResearchBudget(settings, (run) => run("page",{url:"third"})),/reconciliation/);
    assert.equal(calls,2);
  } finally { await rm(directory,{recursive:true,force:true}); }
});
test("Search Console weekly CSV recomputes CTR, preserves dimensions, rejects foreign URLs and inconsistent counts", () => {
  const range = week("2026-12-01");
  const date=parseExport("Date,Clicks,Impressions,Position\n2026-12-01,4,10,2\n2026-12-02,1,90,4","date",range);
  const page=parseExport("Top pages,Clicks,Impressions,Position\nhttps://wearbrief.com/brands,0,8,3","page",range);
  assert.match(report({date,page,device:[],query:[],country:[]},range),/5 \| 100 \| 5.00% \| 3.80/);
  assert.throws(() => parseExport("Top pages,Clicks,Impressions,Position\nhttps://wearbrief.com.invalid/,0,1,4","page",range));
  assert.throws(() => parseExport("Date,Clicks,Impressions,Position\n2026-12-03,2,1,3","date",range));
  assert.throws(() => week("2026-02-30"));
  assert.match(csv(["keyword"],[{keyword:"=FAKE()"}]),/"'=FAKE\(\)"/);
});

test("administrator CLI reads all five dimensions from a local export and prints a weekly report", async () => {
  const directory = await mkdtemp(join(tmpdir(), "wb-gsc-"));
  try {
    for (const [name, dimension, key] of [
      ["Chart", "Date", "2026-12-01"], ["Queries", "Top queries", "fixture"],
      ["Pages", "Top pages", "https://wearbrief.com/brands"], ["Countries", "Country", "United States"],
      ["Devices", "Device", "Mobile"],
    ]) {
      await writeFile(join(directory, name + ".csv"), [dimension + ",Clicks,Impressions,CTR,Position", key + ",1,20,5%,3.5"].join("\n"));
    }
    const cli = await promisify(execFile)(process.execPath, [
      "scripts/seo-search-console-weekly.mjs", "--csv", directory, "--start", "2026-12-01",
    ]);
    assert.match(cli.stdout, /2026-12-01 through 2026-12-07/);
    assert.match(cli.stdout, /1\/7 reported days/);
    assert.match(cli.stdout, /United States \| 1 \| 20 \| 5.00%/);
  } finally { await rm(directory,{recursive:true,force:true}); }
});

import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { competitors, paths, quote, withResearchBudget } from "./seo-research-budget.mjs";

export const markets = {
  US: ["United States", "en"], UK: ["United Kingdom", "en"], CA: ["Canada", "en"],
  AU: ["Australia", "en"], NZ: ["New Zealand", "en"],
  DE: ["Germany", "de"], FR: ["France", "fr"], IT: ["Italy", "it"],
};
export const topics = [
  { label: "Photography", seed: "ai fashion photography", path: "/brands/ai-fashion-photography", test: /fashion photograph|clothing photograph|flat lay to model|fashion photoshoot|modefotografie|photographie de mode|fotografia di moda/i },
  { label: "Model casting", seed: "ai clothing model", path: "/brands/ai-clothing-models", test: /clothing model|fashion model|apparel model|model for clothing|ki[- ]model für kleidung|mannequin ia|modello ia per abbigliamento/i },
  { label: "Static ads", seed: "fashion ad generator", path: "/brands/fashion-ad-generator", test: /fashion ad|clothing ad|apparel ad/i },
  { label: "Motion", seed: "fashion video generator", path: "/brands/fashion-video-generator", test: /fashion video|clothing video|apparel video/i },
  { label: "Ad research", seed: "fashion competitor ad research", path: "/brands/competitor-ad-research", test: /fashion competitor|competitor ad research|fashion ad research/i },
  { label: "Campaign", seed: "fashion campaign generator", path: "/brands/fashion-campaign-generator", test: /fashion campaign|clothing campaign/i },
  { label: "Talking garment ads", seed: "ugc fashion video generator", entry: "/brands/studio/talking-ads", test: /ugc.*(?:fashion|clothing)|(?:fashion|clothing).*ugc|talking garment ad/i },
  { label: "Reference motion", seed: "fashion motion transfer", entry: "/brands/studio/media-tools", test: /fashion motion transfer|motion transfer for (?:fashion|clothing)/i },
];
const normalize = (value) => String(value || "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
const matchTopic = (word) => topics.find((t) => (t.entry || t.label === "Ad research") && t.test.test(word)) || topics.find((t) => t.test.test(word));
const own = "wearbrief.com";
const limit = 20;
const inspectLimit = 3;
const serplimit = 10;
const seedByLanguage = { de: "KI Modefotografie", fr: "photographie de mode IA", it: "fotografia di moda IA" };
const itemList = (record) => record?.result?.[0]?.items || [];
const organic = (row) => row.ranked_serp_element?.serp_item?.type === "organic";
const domainOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

export const headers = ["keyword","country","language","cluster","target_path","feature_entry","source","competitor","competitor_rank","competitor_url","own_rank","volume","difficulty","cpc","intent","serp_features","last_data_update","research_date","source_task_id","source_task_cost_usd","status"];
export const gapHeaders = ["keyword","country","language","competitor","competitor_rank","own_check","expansion_task_id","competitor_task_id","own_task_id","serp_task_id","cluster","target_path","feature_entry","opportunity_score","review"];
export function csv(columns, rows) {
  const cell = (value) => {
    let s = String(value ?? "");
    if (/^[\s]*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"','""') + '"';
  };
  return [columns, ...rows.map((r) => columns.map((h) => r[h]))].map((r) => r.map(cell).join(",")).join("\n") + "\n";
}

export function exactOwnStatus(record, keyword) {
  const result = record?.result?.[0];
  const filter = record?.payload?.filters;
  if (record?.payload?.target !== own || JSON.stringify(filter) !== JSON.stringify(["keyword_data.keyword", "=", keyword]) || !result || result.target !== own) return "unknown";
  const match = itemList(record).find((item) => normalize(item.keyword_data?.keyword) === normalize(keyword) && organic(item));
  if (match) return match.ranked_serp_element.serp_item.rank_group ?? "unknown";
  return result.total_count === 0 && result.items_count === 0 && !itemList(record).length ? "absent_from_provider_index" : "unknown";
}
function score(row, serp) {
  if (![row.volume, row.difficulty].every(Number.isFinite) || !row.intent || !row.cluster || !serp?.length) return "";
  const shares = serp.filter((r) => competitors.includes(domainOf(r.url))).length / serp.length;
  return Math.round(25 + 15 + (["commercial","transactional"].includes(row.intent) ? 20 : 5)
    + Math.min(1, Math.log10(row.volume + 1) / 4) * 12 + (1 - row.difficulty / 100) * 15
    + (1 - shares) * 10 + (/christmas|summer|winter|holiday|black friday/i.test(row.keyword) ? 3 : 0));
}
function keywordRow(record, raw, country, language, source) {
  const data = raw.keyword_data || raw;
  const info = data.keyword_info || {};
  const rank = raw.ranked_serp_element?.serp_item;
  const query = normalize(data.keyword);
  const topic = matchTopic(query);
  return { keyword: query, country, language, cluster: topic?.label, target_path: topic?.path, feature_entry:topic?.entry, source,
    competitor: record.payload.target === own ? "" : (rank && record.payload.target),
    competitor_rank: record.payload.target !== own ? rank?.rank_group : undefined,
    competitor_url: record.payload.target !== own ? rank?.url : undefined,
    own_rank: record.payload.target === own ? rank?.rank_group : undefined, volume: info.search_volume,
    difficulty: data.keyword_properties?.keyword_difficulty, cpc: info.cpc, intent: data.search_intent_info?.main_intent,
    serp_features: data.serp_info?.serp_item_types?.join("|"), last_data_update: info.last_updated_time,
    research_date: record.retrieved, source_task_id: record.task_id, source_task_cost_usd: record.cost,
    status: "provider_observation" };
}

export function researchPlan(market = "US", seed = topics[0].seed) {
  if (!Object.hasOwn(markets, market)) throw new Error("Choose US, UK, CA, AU, NZ, DE, FR or IT.");
  if (!seed.trim() || seed.length > 80) throw new Error("Provide a seed of 1–80 characters.");
  // Includes upper bounds for optional targeted follow-ups and one canonical page inspection.
  return [
    ["locations",1,{}], ["ranked_keywords",6,{limit}], ["relevant_pages",5,{limit}],
    ["domain_intersection",5,{limit}], ["keyword_ideas",1,{limit}], ["keyword_suggestions",1,{limit}],
    ["ranked_keywords",inspectLimit,{limit:1}], ["bulk_keyword_difficulty",1,{keywords:Array(inspectLimit).fill(seed)}],
    ["serp",inspectLimit,{}], ["page",1,{}],
  ].map(([kind,count,payload]) => ({ kind, endpoint: paths[kind], max_calls: count, max_cost_usd: count * quote(kind,payload) / 1_000_000 }));
}

export async function research(execute, { market, seed }) {
  const [country, language] = markets[market];
  const catalog = await execute("locations", {});
  const location = catalog.result.find((r) => r.location_type === "Country" && r.location_name === country &&
    r.available_languages?.some((l) => l.language_code === language && l.available_sources?.includes("google")));
  if (!location?.location_code) throw new Error("This country and language pair is unavailable in the provider catalog.");
  const geo = { location_code: location.location_code, language_code: language };
  const rows = [], pages = [], intersections = [], exactObservations = [];
  const expanded = new Map();
  for (const target of [...competitors, own]) {
    const ranked = await execute("ranked_keywords", { ...geo, target, item_types: ["organic"], limit });
    for (const raw of itemList(ranked).filter(organic)) rows.push(keywordRow(ranked, raw, country, language, "ranked_keywords"));
    if (target === own) continue;
    const page = await execute("relevant_pages", { ...geo, target, limit });
    for (const item of itemList(page)) pages.push({ competitor: target, url: item.page_address, research_date: page.retrieved, source_task_id: page.task_id });
    const intersection = await execute("domain_intersection", { ...geo, target1: target, target2: own, intersections: true, limit });
    for (const item of itemList(intersection)) intersections.push({ competitor: target, keyword: item.keyword_data?.keyword, source_task_id: intersection.task_id });
  }
  for (const kind of ["keyword_ideas", "keyword_suggestions"]) {
    const args = kind === "keyword_ideas" ? { keywords: [seed] } : { keyword: seed, include_seed_keyword: false };
    const data = await execute(kind, { ...geo, ...args, include_serp_info: true, limit });
    for (const raw of itemList(data)) {
      const row = keywordRow(data, raw, country, language, kind);
      if (!row.keyword) continue;
      expanded.set(row.keyword, data.task_id);
      rows.push(row);
    }
  }
  const ranked = rows.filter((r) => r.competitor && r.competitor_rank && expanded.has(r.keyword));
  ranked.sort((a,b) => Number(Boolean(b.cluster)) - Number(Boolean(a.cluster)) || a.competitor_rank - b.competitor_rank || a.keyword.localeCompare(b.keyword));
  const verify = [...new Set(ranked.map((r) => r.keyword))].slice(0, inspectLimit);
  const gaps = [];
  const difficulties = verify.length ? itemList(await execute("bulk_keyword_difficulty", { ...geo, keywords: verify })) : [];
  for (const word of verify) {
    const row = ranked.find((r) => r.keyword === word);
    const confirmed = await execute("ranked_keywords", { ...geo, target: own, filters: ["keyword_data.keyword","=",word], item_types: ["organic"], limit: 1 });
    const result = exactOwnStatus(confirmed, word);
    const serp = await execute("serp", { ...geo, keyword: word, depth: serplimit });
    const firstPage = itemList(serp).filter((i) => i.type === "organic");
    const mention = firstPage.find((r) => domainOf(r.url) === own || domainOf(r.url).endsWith("." + own));
    row.difficulty ??= difficulties.find((r) => normalize(r.keyword) === word)?.keyword_difficulty;
    exactObservations.push({ keyword: word, own_check: result, live_own_position: mention?.rank_group,
      serp_task_id: serp.task_id, own_task_id: confirmed.task_id, observed_urls: firstPage.map((r) => r.url).join("|") });
    if (typeof result === "number") row.own_rank = result;
    if (result !== "absent_from_provider_index" || mention || !firstPage.length || !row.cluster) continue;
    gaps.push({ keyword: word, country, language, competitor: row.competitor, competitor_rank: row.competitor_rank, own_check: result,
      expansion_task_id: expanded.get(word), competitor_task_id: row.source_task_id, own_task_id: confirmed.task_id,
      serp_task_id: serp.task_id, cluster: row.cluster, target_path: row.target_path, feature_entry:row.feature_entry, opportunity_score: score(row, firstPage),
      review: row.target_path ? "existing_page_review_required" : "check_content_inventory_before_drafting" });
  }
  const inspectPath = matchTopic(seed)?.path || "/brands";
  await execute("page", { url: "https://www.wearbrief.com" + inspectPath });
  return { rows, gaps, pages, intersections, exactObservations };
}

async function main() {
  const { values } = parseArgs({ options: { live: {type:"boolean", default:false}, market: {type:"string", default:"US"}, seed:{type:"string"}, "budget-usd":{type:"string"} } });
  const language = markets[values.market]?.[1];
  const seed = values.seed ?? seedByLanguage[language] ?? topics[0].seed;
  const plan = researchPlan(values.market, seed);
  const upper = plan.reduce((s,p) => s + p.max_cost_usd, 0);
  if (!values.live) {
    console.log(JSON.stringify({ mode:"offline_plan", market:values.market, seed, plan, max_cost_usd:Number(upper.toFixed(6)) }, null, 2));
    return;
  }
  const { DATAFORSEO_LOGIN: login, DATAFORSEO_PASSWORD: password, WEARBRIEF_SEO_RESEARCH_ENABLED: enabled } = process.env;
  if (enabled !== "true" || !login || !password) throw new Error("Live research requires explicit enablement and private DataForSEO credentials.");
  if (!/^\d+(?:\.\d{1,6})?$/.test(values["budget-usd"] || "")) throw new Error("Set --budget-usd to the explicitly approved cumulative limit.");
  const directory = join(homedir(), ".wearbrief", "seo-research");
  const budget = Math.round(Number(values["budget-usd"]) * 1_000_000);
  const result = await withResearchBudget({ directory, budget, auth:Buffer.from(login + ":" + password).toString("base64") },
    (execute) => research(execute, { market: values.market, seed }));
  const out = join(directory, "reports", new Date().toISOString().slice(0,10), values.market, Buffer.from(seed).toString("base64url"));
  await mkdir(out, { recursive:true, mode:0o700 });
  const keywordRows = result.rows.filter((r) => r.keyword);
  // Keep one export row per keyword/domain so two independently ranked competitors remain attributable.
  const seen = new Set();
  const unique = keywordRows.filter((r) => {
    const key = JSON.stringify([r.keyword, r.competitor || (r.source === "ranked_keywords" ? own : "expansion")]);
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
  const files = [
    ["SEO_KEYWORDS.csv", headers, unique], ["SEO_KEYWORD_GAPS.csv", gapHeaders, result.gaps],
    ["SEO_RANKED_PAGES.csv", ["competitor","url","research_date","source_task_id"], result.pages],
    ["SEO_INTERSECTIONS.csv", ["competitor","keyword","source_task_id"], result.intersections],
    ["SEO_SERP_CHECKS.csv", ["keyword","own_check","live_own_position","serp_task_id","own_task_id","observed_urls"], result.exactObservations],
  ];
  for (const [name, columns, records] of files) await writeFile(join(out,name), csv(columns,records), {mode:0o600});
  console.log("Saved private research exports to " + out);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e.message); process.exitCode=1; });

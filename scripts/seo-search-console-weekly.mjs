import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { parse } from "csv-parse/sync";

const dimensions = {
  date: { file: "Dates.csv", aliases: ["date","dates"] },
  query: { file: "Queries.csv", aliases: ["top queries","query","queries"] },
  page: { file: "Pages.csv", aliases: ["top pages","page","pages"] },
  country: { file: "Countries.csv", aliases: ["country","countries","top countries"] },
  device: { file: "Devices.csv", aliases: ["device","devices","top devices"] },
};
export function week(start) {
  if (!/^\d{4}-\d\d-\d\d$/.test(start || "")) throw new Error("Supply the inclusive start date YYYY-MM-DD.");
  const date = new Date(start + "T00:00:00Z");
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0,10) !== start) throw new Error("Invalid start date.");
  date.setUTCDate(date.getUTCDate()+6);
  return { start, end: date.toISOString().slice(0,10) };
}
function number(value, integer) {
  const raw = String(value ?? "").trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw)) throw new Error("Invalid metric in Search Console export.");
  const n = Number(raw.replaceAll(",", ""));
  if (!Number.isFinite(n) || (integer && !Number.isSafeInteger(n))) throw new Error("Invalid Search Console count.");
  return n;
}
function validate(rows, dimension, range) {
  const seen = new Set();
  return rows.map((row) => {
    const key = row.key;
    if (!key || seen.has(key)) throw new Error("Missing or duplicated " + dimension + " in the weekly export.");
    seen.add(key);
    const clicks = number(row.clicks, true), impressions = number(row.impressions, true);
    const position = impressions ? number(row.position, false) : null;
    if (clicks > impressions || (impressions && position < 1)) throw new Error("Inconsistent Search Console metrics.");
    if (dimension === "date" && (week(key).start < range.start || key > range.end)) throw new Error("A daily row lies outside the selected week.");
    if (dimension === "page" && !/^https?:\/\/(?:[a-z0-9-]+\.)*wearbrief\.com\//i.test(key)) throw new Error("Export contains a page outside the WearBrief domain.");
    return { key, clicks, impressions, position };
  });
}
export function parseExport(content, dimension, range) {
  const table = parse(content, { bom:true, skip_empty_lines:true, trim:true });
  const columns = (table.shift() || []).map((col) => col.toLowerCase());
  const key = columns.findIndex((name) => dimensions[dimension].aliases.includes(name));
  const clicks = columns.indexOf("clicks"), impressions = columns.indexOf("impressions");
  const position = columns.findIndex((n) => ["position","average position"].includes(n));
  if ([key,clicks,impressions,position].includes(-1)) throw new Error("Missing " + dimension + " or a metric in the English Web performance export.");
  return validate(table.map((r) => ({ key:r[key], clicks:r[clicks], impressions:r[impressions], position:r[position] })),dimension,range);
}
async function fromFiles(dir, range) {
  const datasets = {};
  for (const [dimension, info] of Object.entries(dimensions)) {
    let contents;
    try { contents = await readFile(join(dir, info.file), "utf8"); }
    catch (e) {
      if (dimension !== "date" || e.code !== "ENOENT") throw e;
      contents = await readFile(join(dir, "Chart.csv"), "utf8");
    }
    datasets[dimension] = parseExport(contents, dimension, range);
  }
  return datasets;
}
async function fromApi(range) {
  const token = process.env.GSC_ACCESS_TOKEN;
  if (!token) throw new Error("GSC_ACCESS_TOKEN must contain an authorized read-only Google access token.");
  const property = "sc-domain:wearbrief.com";
  const endpoint = "https://www.googleapis.com/webmasters/v3/sites/" + encodeURIComponent(property) + "/searchAnalytics/query";
  const datasets = {};
  for (const dimension of Object.keys(dimensions)) {
    const response = await fetch(endpoint, { method:"POST", redirect:"error", signal:AbortSignal.timeout(30000),
      headers:{ Authorization:"Bearer " + token,"Content-Type":"application/json" },
      body:JSON.stringify({ startDate:range.start, endDate:range.end, dimensions:[dimension], type:"web", dataState:"final", rowLimit:1000 }),
    });
    if (!response.ok) throw new Error("Search Console HTTP " + response.status + " for " + dimension + ". Verify property access and token expiry.");
    const body = await response.json();
    if (body.rows !== undefined && !Array.isArray(body.rows)) throw new Error("Invalid Search Console response.");
    datasets[dimension] = validate((body.rows || []).map((r) => ({...r, key:r.keys?.[0]})), dimension,range);
  }
  return datasets;
}
function label(text) { return String(text).replace(/[\r\n]+/g," ").replace(/[<>\[\]|*_]/g,(ch) => "\\" + ch); }
const ctr = (row) => row.impressions ? (row.clicks / row.impressions * 100).toFixed(2) + "%" : "—";
export function report(data, range) {
  const daily = data.date;
  if (!daily.length) throw new Error("No reported daily performance for this week.");
  const total = daily.reduce((s,r) => ({ clicks:s.clicks+r.clicks, impressions:s.impressions+r.impressions, weighted:s.weighted+(r.position || 0)*r.impressions }),{clicks:0, impressions:0, weighted:0});
  const lines = ["# WearBrief weekly Google Search performance", "", range.start + " through " + range.end + " · Web search · " + daily.length + "/7 reported days", "",
    "Clicks | Impressions | CTR | Impression-weighted average position", "---: | ---: | ---: | ---:",
    [total.clicks,total.impressions,ctr(total),total.impressions ? (total.weighted/total.impressions).toFixed(2) : "—"].join(" | "),
    "", "Totals use the daily series. Google can omit anonymized queries and limit dimension rows. Averages derived from rounded CSV positions are approximate."];
  for (const [key, title] of [["query","Queries"],["page","Landing pages"],["country","Countries"],["device","Devices"]]) {
    lines.push("", "## " + title, "", "Showing up to ten rows by impressions from " + data[key].length + " returned rows.", "",
      "Dimension | Clicks | Impressions | CTR | Average position", "--- | ---: | ---: | ---: | ---:");
    for (const row of [...data[key]].sort((a,b) => b.impressions - a.impressions || b.clicks - a.clicks).slice(0,10)) {
      lines.push([label(row.key),row.clicks,row.impressions,ctr(row),row.position ?? "—"].join(" | "));
    }
  }
  const candidate = [...data.page].filter((r) => r.impressions > 0 && r.clicks === 0).sort((a,b) => b.impressions - a.impressions)[0];
  lines.push("", "## Editorial review", "", candidate ? "Review search intent, title and snippet for " + label(candidate.key) + ". The export records " + candidate.impressions + " impressions and zero clicks in this period." : "No returned landing page recorded impressions and zero clicks in this period.");
  return lines.join("\n");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values } = parseArgs({ options:{start:{type:"string"}, csv:{type:"string"}, api:{type:"boolean"}} });
    if (Boolean(values.api) === Boolean(values.csv)) throw new Error("Choose --csv <unzipped export directory> or --api.");
    const range=week(values.start);
    console.log(report(values.api ? await fromApi(range) : await fromFiles(values.csv,range),range));
  } catch (error) { console.error(error.message); process.exitCode=1; }
}

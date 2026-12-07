// Import one day of the verified property's Web search "Pages" export.
import fs from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { publicPages } from "../src/lib/seo/registry.ts";
import { brandPublicPaths } from "../src/lib/brands/marketing.ts";
import { discoverability } from "../src/lib/seo/environment.ts";
const [day, file, mode] = process.argv.slice(2);
const site = discoverability(
  process.env.NEXT_PUBLIC_APP_URL,
  "production",
  "production",
);
if (
  !day ||
  !/^\d{4}-\d\d-\d\d$/.test(day) ||
  new Date(day + "T00:00:00Z").toISOString().slice(0, 10) !== day ||
  !file ||
  !site.origin ||
  !["--apply", undefined].includes(mode)
)
  throw Error(
    "Set the verified production origin and supply YYYY-MM-DD and a one-day Pages.csv export. Pass --apply to save.",
  );
const content = (await fs.readFile(file, "utf8")).replace(/^\uFEFF/, "").trim();
// Search Console page URLs and count fields use one physical line per record.
function fields(line) {
  const values = [];
  let field = "",
    quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') {
      if (quoted && line[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && line[i] === ",") {
      values.push(field);
      field = "";
    } else field += line[i];
  }
  if (quoted) throw Error("Unterminated quoted CSV field.");
  return [...values, field];
}
const [head, ...lines] = content.split(/\r?\n/);
const headers = fields(head).map((s) => s.trim().toLowerCase());
const pageCol = headers.findIndex(
    (s) => s === "top pages" || s === "page" || s === "pages",
  ),
  clickCol = headers.indexOf("clicks"),
  impCol = headers.indexOf("impressions");
if ([pageCol, clickCol, impCol].includes(-1))
  throw Error(
    "Use an English-language Search Console Pages CSV with Clicks and Impressions columns.",
  );
const rows = new Map();
for (const line of lines) {
  const values = fields(line),
    url = new URL(values[pageCol]);
  if (url.origin !== site.origin)
    throw Error("The export includes a different origin.");
  if (url.search || url.hash || !(publicPages.has(url.pathname)||brandPublicPaths.includes(url.pathname))) continue;
  const number = (s) => {
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s)) throw Error("Invalid count.");
    return Number(s.replaceAll(",", ""));
  };
  const clicks = number(values[clickCol]),
    impressions = number(values[impCol]);
  if (clicks > impressions || rows.has(url.pathname))
    throw Error(
      "Invalid counts or duplicate page. Use a single-day page export.",
    );
  rows.set(url.pathname, { day, page: url.pathname, clicks, impressions });
}
if (!rows.size) throw Error("The export contains no approved canonical pages.");
if (mode === "--apply") {
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false } },
  );
  const { error } = await db
    .from("growth_search_daily")
    .upsert([...rows.values()], { onConflict: "day,page" });
  if (error)
    throw Error("Import failed. Check the schema and service-role access.");
}
console.log(
  (mode === "--apply" ? "Saved" : "Validated") +
    " " +
    rows.size +
    " canonical pages for " +
    day +
    ".",
);

import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const [file, mode] = args;
if (!file || file.startsWith("--") || args.length > 2 || (mode && mode !== "--apply")) {
  throw Error("Usage: node scripts/import-provider-costs.mjs invoices.csv [--apply]");
}

const csv = (await readFile(file, "utf8")).replace(/^\uFEFF/, "").trim();
const [header, ...lines] = csv.split(/\r?\n/);
// All five fields are tokens. No field in this format can contain a comma or newline.
function fields(line) {
  return line.split(",").map((field) => field.trim().replace(/^"([^"]*)"$/, "$1"));
}
if (fields(header).join(",") !== "month,provider,service,currency,amount_cents") {
  throw Error("Expected CSV columns: month,provider,service,currency,amount_cents");
}

const rows = new Map();
for (const [index, line] of lines.entries()) {
  const values = fields(line);
  const [month, provider, service, currency, cents] = values;
  const error = (reason) => Error("Line " + (index + 2) + ": " + reason);
  if (values.length !== 5) throw error("expected five fields.");
  if (!/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw error("use YYYY-MM for the invoice month.");
  if (!/^[a-z0-9][a-z0-9_-]{0,59}$/.test(provider)) throw error("use a lowercase provider identifier.");
  if (service !== "search" && service !== "generation") throw error("service must be search or generation.");
  if (currency !== "USD") throw error("only invoice-confirmed USD amounts are supported.");
  if (!/^\d+$/.test(cents) || Number(cents) > 2147483647) throw error("amount_cents must be a nonnegative 32-bit integer.");
  const key = [month, provider, service].join("/");
  if (rows.has(key)) throw error("duplicate month, provider and service. Supply the confirmed monthly total once.");
  rows.set(key, { month: month + "-01", provider, service, currency, amount_cents: Number(cents) });
}
if (!rows.size) throw Error("No invoice totals to import.");

if (mode === "--apply") {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw Error("Set the intended Supabase URL and server secret before applying an import.");
  const db = createClient(url, secret, { auth: { persistSession: false } });
  const { error } = await db.from("growth_provider_costs").upsert([...rows.values()], {
    onConflict: "month,provider,service",
  });
  if (error) throw Error("Invoice import failed. Check the migration and server-role access.");
}
console.log((mode === "--apply" ? "Saved" : "Validated") + " " + rows.size + " monthly provider/service totals.");

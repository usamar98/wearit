import {
  demandMarkets,
  demandLanguages,
  type DemandKeyword,
  type DemandQuery,
  type DemandReport,
} from "./demand";

const origin = "https://api.dataforseo.com/v3/dataforseo_labs";
export const demandPricing = {
  endpoint: "google/keyword_suggestions/live",
  limit: 10,
  taskMicros: 12_000,
  itemMicros: 120,
  source:
    "https://dataforseo.com/pricing/dataforseo-labs/dataforseo-google-api",
} as const;
export const demandEstimateMicros =
  demandPricing.taskMicros +
  (demandPricing.limit + 1) * demandPricing.itemMicros;
type ObjectValue = Record<string, unknown>;
const object = (v: unknown): ObjectValue =>
  v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as ObjectValue)
    : {};
const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const integer = (v: unknown) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null;
const micros = (v: unknown) =>
  typeof v === "number" && v >= 0 && Number.isSafeInteger(Math.round(v * 1e6))
    ? Math.round(v * 1e6)
    : null;
function dateString(v: unknown) {
  if (typeof v !== "string") return null;
  const normalized = v
    .replace(/^(\d{4}-\d\d-\d\d) /, "$1T")
    .replace(/ ([+-]\d\d:\d\d)$/, "$1");
  const time = Date.parse(normalized);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}
export class DemandProviderError extends Error {
  constructor(
    public actualMicros: number | null,
    public taskId: string | null,
    public confirmedUnbilled = false,
  ) {
    super("Research data could not be verified.");
  }
}
type Credentials = { login: string; password: string };
function auth(credentials: Credentials) {
  return {
    Authorization:
      "Basic " +
      Buffer.from(credentials.login + ":" + credentials.password).toString(
        "base64",
      ),
    "Content-Type": "application/json",
  };
}
type MarketCatalogue = Map<string, number>;
export function parseDemandCatalogue(data: unknown): MarketCatalogue {
  const body = object(data),
    tasks = array(body.tasks),
    task = object(tasks[0]);
  if (
    body.status_code !== 20000 ||
    tasks.length !== 1 ||
    task.status_code !== 20000 ||
    !Array.isArray(task.result)
  )
    throw new Error("Market directory unavailable");
  const map: MarketCatalogue = new Map();
  for (const raw of task.result) {
    const row = object(raw),
      code = integer(row.location_code);
    if (
      !code ||
      row.location_type !== "Country" ||
      !Object.hasOwn(demandMarkets, String(row.country_iso_code))
    )
      continue;
    for (const rawLanguage of array(row.available_languages)) {
      const lang = object(rawLanguage);
      if (
        Object.hasOwn(demandLanguages, String(lang.language_code)) &&
        array(lang.available_sources).includes("google")
      )
        map.set(row.country_iso_code + "/" + String(lang.language_code), code);
    }
  }
  if (!map.size) throw new Error("Market directory unavailable");
  return map;
}
let catalogue: { expires: number; task: Promise<MarketCatalogue> } | undefined;
export async function resolveDemandLocation(
  query: DemandQuery,
  credentials: Credentials,
  transport = fetch,
) {
  if (!catalogue || catalogue.expires < Date.now()) {
    const task = transport(origin + "/locations_and_languages", {
      headers: auth(credentials),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    }).then(async (r) => {
      if (!r.ok) throw new Error("Market directory unavailable");
      return parseDemandCatalogue(await r.json());
    });
    catalogue = { expires: Date.now() + 86_400_000, task };
    task.catch(() => {
      if (catalogue?.task === task) catalogue = undefined;
    });
  }
  return (
    (await catalogue.task).get(query.country + "/" + query.language) ?? null
  );
}

function readKeyword(
  raw: unknown,
  location: number,
  language: string,
): DemandKeyword {
  const item = object(raw);
  if (
    item.se_type !== "google" ||
    item.location_code !== location ||
    item.language_code !== language ||
    typeof item.keyword !== "string" ||
    !item.keyword.trim() ||
    item.keyword.length > 200
  )
    throw new Error("Invalid keyword record");
  const info = object(item.keyword_info),
    properties = object(item.keyword_properties),
    intent = object(item.search_intent_info).main_intent;
  const periods = new Map<string, number | null>();
  for (const p of array(info.monthly_searches)) {
    const point = object(p),
      year = integer(point.year),
      month = integer(point.month),
      volume = integer(point.search_volume);
    if (year === null || year < 2000 || year > 2100 || !month || month > 12)
      continue;
    const key = year + "-" + String(month).padStart(2, "0");
    periods.set(
      key,
      periods.has(key) && periods.get(key) !== volume ? null : volume,
    );
  }
  const difficulty = integer(properties.keyword_difficulty);
  return {
    keyword: item.keyword.trim(),
    volume: integer(info.search_volume),
    updatedAt: dateString(info.last_updated_time),
    difficulty: difficulty !== null && difficulty <= 100 ? difficulty : null,
    intent:
      typeof intent === "string" &&
      ["commercial", "transactional", "informational", "navigational"].includes(
        intent,
      )
        ? intent
        : null,
    months: [...periods]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-48)
      .flatMap(([month, volume]) =>
        volume === null ? [] : [{ month, volume }],
      ),
  };
}

export async function fetchDemandSnapshot(
  query: DemandQuery,
  location: number,
  jobId: string,
  credentials: Credentials,
  transport = fetch,
) {
  let actualMicros: number | null = null,
    taskId: string | null = null;
  try {
    const response = await transport(origin + "/" + demandPricing.endpoint, {
      method: "POST",
      headers: auth(credentials),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(35_000),
      body: JSON.stringify([
        {
          keyword: query.keyword,
          location_code: location,
          language_code: query.language,
          include_seed_keyword: true,
          limit: demandPricing.limit,
          tag: jobId,
        },
      ]),
    });
    const body = object(await response.json()),
      tasks = array(body.tasks),
      task = object(tasks[0]);
    const cost = micros(task.cost),
      total = micros(body.cost),
      echo = object(task.data);
    if (cost !== null || total !== null)
      actualMicros = Math.max(cost ?? 0, total ?? 0);
    if (tasks.length !== 1) throw new Error("Unexpected task count");
    const consistentCost = cost !== null && cost === total;
    if (typeof task.id === "string" && task.id.length <= 120) taskId = task.id;
    const identityMatches =
      echo.keyword === query.keyword &&
      echo.location_code === location &&
      echo.language_code === query.language &&
      echo.tag === jobId;
    if (
      !response.ok ||
      !identityMatches ||
      body.status_code !== 20000 ||
      task.status_code !== 20000 ||
      body.tasks_error !== 0
    ) {
      // Ambiguous transport, missing billing data or an uncorrelated response stays reserved.
      throw new DemandProviderError(
        actualMicros,
        taskId,
        response.ok &&
          identityMatches &&
          body.status_code === 20000 &&
          typeof task.status_code === "number" &&
          task.status_code >= 40000 &&
          consistentCost &&
          actualMicros === 0,
      );
    }
    if (!consistentCost || actualMicros === null || !taskId)
      throw new Error("Missing task receipt");
    const results = array(task.result);
    if (results.length !== 1) throw new Error("Missing result");
    const data = object(results[0]),
      rows = array(data.items);
    const empty = data.items_count === 0 && data.seed_keyword_data == null;
    if (
      data.se_type !== "google" ||
      data.seed_keyword !== query.keyword ||
      ((!empty || data.location_code !== null) &&
        data.location_code !== location) ||
      ((!empty || data.language_code !== null) &&
        data.language_code !== query.language) ||
      data.items_count !== rows.length ||
      rows.length > demandPricing.limit ||
      (!Array.isArray(data.items) && data.items !== null)
    )
      throw new Error("Unexpected result scope");
    const seed =
      data.seed_keyword_data == null
        ? null
        : readKeyword(data.seed_keyword_data, location, query.language);
    if (seed && seed.keyword.toLowerCase() !== query.keyword)
      throw new Error("Unexpected seed");
    const related = new Map<string, DemandKeyword>();
    for (const raw of rows) {
      const item = readKeyword(raw, location, query.language),
        key = item.keyword.toLowerCase();
      if (key !== query.keyword) related.set(key, item);
    }
    const report: DemandReport = {
      ...query,
      id: jobId,
      observedAt: new Date().toISOString(),
      source: "DataForSEO Labs",
      seed,
      related: [...related.values()],
    };
    return { report, actualMicros, taskId };
  } catch (error) {
    if (error instanceof DemandProviderError) throw error;
    throw new DemandProviderError(actualMicros, taskId);
  }
}

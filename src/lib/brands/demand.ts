import { z } from "zod";

export const demandMarkets = {
  US: "United States",
  GB: "United Kingdom",
  CA: "Canada",
  AU: "Australia",
  NZ: "New Zealand",
  DE: "Germany",
  FR: "France",
  IT: "Italy",
} as const;
export const demandLanguages = {
  en: "English",
  de: "German",
  fr: "French",
  it: "Italian",
} as const;
export const demandCountrySchema = z.enum([
  "US",
  "GB",
  "CA",
  "AU",
  "NZ",
  "DE",
  "FR",
  "IT",
]);
export const demandLanguageSchema = z.enum(["en", "de", "fr", "it"]);
export const demandQuerySchema = z.object({
  keyword: z
    .string()
    .max(120)
    .transform((value) =>
      value.normalize("NFKC").trim().toLowerCase().replace(/\s+/gu, " "),
    )
    .pipe(
      z
        .string()
        .min(2)
        .max(80)
        .regex(/^[\p{L}\p{N}][\p{L}\p{N}\p{M}\s&'’.-]*$/u),
    ),
  country: demandCountrySchema,
  language: demandLanguageSchema,
});
export type DemandQuery = z.infer<typeof demandQuerySchema>;
export const demandKeywordSchema = z.object({
  keyword: z.string().min(1).max(200),
  volume: z.number().int().nonnegative().nullable(),
  difficulty: z.number().min(0).max(100).nullable(),
  intent: z.string().max(40).nullable(),
  updatedAt: z.iso.datetime().nullable(),
  months: z
    .array(
      z.object({
        month: z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/),
        volume: z.number().int().nonnegative(),
      }),
    )
    .max(48),
});
export type DemandKeyword = z.infer<typeof demandKeywordSchema>;
export const demandReportSchema = demandQuerySchema.extend({
  id: z.uuid(),
  source: z.literal("DataForSEO Labs"),
  observedAt: z.iso.datetime(),
  seed: demandKeywordSchema.nullable(),
  related: z.array(demandKeywordSchema).max(10),
});
export type DemandReport = z.infer<typeof demandReportSchema>;

const monthKey = (time: Date) => time.toISOString().slice(0, 7);
function monthOffset(date: Date, offset: number) {
  return monthKey(
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1)),
  );
}

// Compare two adjacent, complete three-month windows. Missing months are never zero-filled.
export function demandGrowth(row: DemandKeyword, asOf: Date) {
  const values = new Map(row.months.map((item) => [item.month, item.volume]));
  const latest = [...values.keys()]
    .filter((month) => month < monthKey(asOf))
    .sort()
    .at(-1);
  if (!latest || latest < monthOffset(asOf, -3)) return null;
  const last = new Date(latest + "-01T00:00:00Z");
  const window = Array.from({ length: 6 }, (_, i) =>
    values.get(monthOffset(last, i - 5)),
  );
  if (window.some((n) => n === undefined)) return null;
  const volumes = window as number[];
  const baseline = volumes[0] + volumes[1] + volumes[2];
  if (!baseline) return null;
  return {
    percent: Math.round(
      ((volumes[3] + volumes[4] + volumes[5]) / baseline - 1) * 100,
    ),
    from: monthOffset(last, -5),
    through: latest,
  };
}

const scoreWeights = {
  demand: 25,
  growth: 20,
  season: 15,
  relevance: 25,
  intent: 15,
};
type Factor = keyof typeof scoreWeights;
type PlanningContext = {
  keyword: string;
  country: string;
  category?: string;
  season?: string;
  relatedCategories?: string[];
};
function seasonalSignal(
  row: DemandKeyword,
  context: PlanningContext,
  date: Date,
) {
  const seasons = ["winter", "spring", "summer", "autumn"];
  let index = seasons.indexOf(
    context.season?.toLowerCase().replace("fall", "autumn") ?? "",
  );
  if (index < 0) return null;
  if (["AU", "NZ"].includes(context.country)) index = (index + 2) % 4;
  const months = new Map(
    row.months.map((value) => [value.month, value.volume]),
  );
  const latest = [...months.keys()]
    .filter((m) => m < monthKey(date))
    .sort()
    .at(-1);
  if (!latest || latest < monthOffset(date, -3)) return null;
  const end = new Date(latest + "-01T00:00:00Z");
  let total = 0,
    seasonal = 0;
  for (let i = 0; i < 12; i++) {
    const key = monthOffset(end, -i),
      value = months.get(key);
    if (value === undefined) return null;
    total += value;
    if (Math.floor((Number(key.slice(-2)) % 12) / 3) === index)
      seasonal += value;
  }
  return total ? Math.min(100, Math.round((50 * seasonal * 4) / total)) : null;
}

export function scoreDemandOpportunity(
  row: DemandKeyword,
  context: PlanningContext,
  asOf = new Date(),
  weights: Partial<Record<Factor, number>> = {},
) {
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const queryWords = new Set(words(context.keyword));
  const terms = new Set(words(row.keyword));
  const matched = [...queryWords].filter((w) => terms.has(w)).length;
  const categoryMatch = [
    context.category,
    ...(context.relatedCategories ?? []),
  ].some((c) => c && words(c).some((w) => terms.has(w)));
  const growth = demandGrowth(row, asOf);
  const signals: Record<Factor, number | null> = {
    demand:
      row.volume === null
        ? null
        : Math.min(100, Math.round(25 * Math.log10(1 + row.volume))),
    growth: growth ? Math.max(0, Math.min(100, 50 + growth.percent)) : null,
    season: seasonalSignal(row, context, asOf),
    relevance: queryWords.size
      ? Math.min(
          100,
          Math.round((100 * matched) / queryWords.size) +
            (categoryMatch ? 10 : 0),
        )
      : null,
    intent:
      (
        {
          transactional: 100,
          commercial: 85,
          informational: 35,
          navigational: 20,
        } as Record<string, number>
      )[row.intent ?? ""] ?? null,
  };
  const factors = (Object.keys(signals) as Factor[]).map((key) => {
    const weight = weights[key] ?? scoreWeights[key];
    return {
      key,
      value: signals[key],
      weight: Number.isFinite(weight) && weight >= 0 ? weight : 0,
    };
  });
  const covered = factors.reduce(
    (sum, f) => sum + (f.value === null ? 0 : f.weight),
    0,
  );
  const measurable = factors.some(
    (f) => f.key !== "relevance" && f.value !== null && f.weight > 0,
  );
  return {
    score:
      measurable && covered
        ? Math.round(
            factors.reduce((sum, f) => sum + (f.value ?? 0) * f.weight, 0) /
              covered,
          )
        : null,
    factors,
    growth,
  };
}

// Same term, language, provider metric, and latest common closed calendar month.
export function compareDemandMarkets(
  left: DemandReport,
  right: DemandReport,
  asOf = new Date(),
) {
  if (
    left.keyword !== right.keyword ||
    left.language !== right.language ||
    left.country === right.country ||
    !left.seed ||
    !right.seed
  )
    return null;
  const cutoff = [asOf.toISOString(), left.observedAt, right.observedAt]
    .sort()[0]
    .slice(0, 7);
  const other = new Map(right.seed.months.map((m) => [m.month, m.volume]));
  const point = left.seed.months
    .filter((m) => m.month < cutoff && other.has(m.month))
    .sort((a, b) => b.month.localeCompare(a.month))[0];
  return point
    ? { month: point.month, left: point.volume, right: other.get(point.month)! }
    : null;
}

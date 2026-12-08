import type { DemandQuery, DemandReport } from "./demand";
import { workspaceHref } from "./merchant-journey";

type Country = DemandQuery["country"];
export type SeasonalEvent = {
  title: string;
  kind: "Calendar occasion" | "Retail occasion" | "Planning window";
  start: string;
  end: string;
  season: "winter" | "spring" | "summer" | "autumn";
  source: string | null;
};
const markets = {
  US: ["us", "America/New_York"], GB: ["uk", "Europe/London"],
  CA: ["canada", "America/Toronto"], AU: ["australia", "Australia/Sydney"],
  NZ: ["new-zealand", "Pacific/Auckland"], DE: ["germany", "Europe/Berlin"],
  FR: ["france", "Europe/Paris"], IT: ["italy", "Europe/Rome"],
} as const;
const national: Partial<Record<Country, [string, number, number]>> = {
  US: ["Independence Day", 7, 4], CA: ["Canada Day", 7, 1],
  AU: ["Australia Day", 1, 26], NZ: ["Waitangi Day", 2, 6],
  DE: ["German Unity Day", 10, 3], FR: ["Fête nationale", 7, 14],
  IT: ["Festa della Repubblica", 6, 2],
};
const december26: Partial<Record<Country, string>> = {
  GB: "Boxing Day", CA: "Boxing Day", NZ: "Boxing Day", AU: "Boxing Day / Proclamation Day",
  DE: "Second Day of Christmas", IT: "Santo Stefano",
};
// Editorial preparation windows, deliberately independent of local school opening dates.
const schoolPrep: Record<Country, [number, number, number, number]> = {
  US: [7,1,8,15], GB: [7,15,8,31], CA: [7,15,8,31], AU: [1,2,1,31],
  NZ: [1,5,1,31], DE: [6,15,8,15], FR: [7,15,8,31], IT: [8,1,9,10],
};
const southern = (country: Country) => country === "AU" || country === "NZ";
const calendarDate = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day));
const iso = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (date: Date, days: number) => new Date(date.valueOf() + days * 86_400_000);
function weekday(year: number, month: number, dayOfWeek: number, occurrence: number) {
  const first = calendarDate(year, month, 1);
  return addDays(first, (7 + dayOfWeek - first.getUTCDay()) % 7 + 7 * (occurrence - 1));
}
// Gregorian Easter using the US Naval Observatory's ecclesiastical-calendar algorithm.
// https://aa.usno.navy.mil/faq/easter
function easter(year: number) {
  const century = Math.floor(year / 100);
  const cycle = year % 19;
  const correction = Math.floor((century - 17) / 25);
  const epact = (century - Math.floor(century / 4) - Math.floor((century - correction) / 3) + 19 * cycle + 15) % 30;
  const offset = epact - Math.floor(epact / 28) * (1 - Math.floor(epact / 28) * Math.floor(29 / (epact + 1)) * Math.floor((21 - cycle) / 11));
  const day = offset - (year + Math.floor(year / 4) + offset + 2 - century + Math.floor(century / 4)) % 7;
  const month = 3 + Math.floor((day + 40) / 44);
  return calendarDate(year, month, day + 28 - 31 * Math.floor(month / 4));
}
function familyDates(country: Country, year: number) {
  const sunday = easter(year);
  let mother = weekday(year, 5, 0, 2);
  let father = weekday(year, 6, 0, 3);
  if (country === "GB") mother = addDays(sunday, -21);
  if (country === "FR") {
    const lastMay = calendarDate(year, 5, 31);
    mother = addDays(lastMay, -lastMay.getUTCDay());
    if (mother.valueOf() === addDays(sunday, 49).valueOf()) mother = weekday(year, 6, 0, 1);
  }
  if (country === "DE") father = addDays(sunday, 39);
  if (country === "IT") father = calendarDate(year, 3, 19);
  if (southern(country)) father = weekday(year, 9, 0, 1);
  return { mother, father };
}
function seasonFor(country: Country, month: number): SeasonalEvent["season"] {
  const index = Math.floor((month % 12) / 3);
  return (["winter", "spring", "summer", "autumn"] as const)[(index + (southern(country) ? 2 : 0)) % 4];
}
export function marketCalendarDay(country: Country, instant = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: markets[country][1], year: "numeric", month: "2-digit", day: "2-digit",
  }).format(instant);
}

function forYear(country: Country, year: number) {
  const results: SeasonalEvent[] = [];
  const calendar = "https://www.timeanddate.com/holidays/" + markets[country][0] + "/" + year;
  const date = (month: number, day: number) => calendarDate(year, month, day);
  function add(title: string, start: Date, source: string | null = calendar, kind: SeasonalEvent["kind"] = "Calendar occasion", end = start, season = seasonFor(country, start.getUTCMonth()+1)) {
    results.push({ title, kind, start: iso(start), end: iso(end), season, source });
  }
  add("New Year's Day", date(1, 1));
  add("Valentine's Day", date(2, 14));
  const { mother, father } = familyDates(country, year);
  const motherSource = country === "FR" ? "https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000006905391" :
    country === "GB" ? "https://www.timeanddate.com/holidays/uk/mothering-sunday" : calendar;
  add(country === "GB" ? "Mothering Sunday" : "Mother's Day", mother, motherSource);
  add("Father's Day", father, country === "DE" ? "https://www.berlin.de/en/events/specials/7173169-7523250-fathers-day-in-berlin.en.html" : calendar);
  const regional = national[country];
  if (regional) add(regional[0], date(regional[1], regional[2]));
  add("Halloween", date(10, 31));
  const thanksgiving = weekday(year, 11, 4, 4);
  add("Black Friday", addDays(thanksgiving, 1), "https://www.timeanddate.com/holidays/us/black-friday", "Retail occasion");
  add("Cyber Monday", addDays(thanksgiving, 4), "https://www.timeanddate.com/holidays/us/cyber-monday", "Retail occasion");
  add("Christmas Day", date(12, 25));
  if (december26[country]) add(december26[country], date(12, 26));
  const south = southern(country);
  add("Summer collection planning", date(south ? 9 : 4, 1), null, "Planning window", date(south ? 10 : 5, 31), "summer");
  add("Winter collection planning", date(south ? 3 : 9, 1), null, "Planning window", date(south ? 4 : 10, south ? 30 : 31), "winter");
  const [m1,d1,m2,d2] = schoolPrep[country];
  add("Back-to-school planning", date(m1,d1), null, "Planning window", date(m2,d2));
  return results;
}
export function upcomingSeasonalEvents(country: Country, today: string) {
  const current = new Date(today + "T00:00:00Z");
  const year = current.getUTCFullYear();
  const until = iso(calendarDate(year + 1, current.getUTCMonth()+1, current.getUTCDate()));
  return [...forYear(country, year), ...forYear(country, year + 1)]
    .filter((event) => event.end >= today && event.start < until)
    .sort((a,b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}
export function calendarHistory(report: DemandReport | null, country: Country, language: DemandQuery["language"], start: string, today: string) {
  if (!report?.seed || report.country !== country || report.language !== language) return [];
  const cutoff = [report.observedAt.slice(0,7), today.slice(0,7)].sort()[0];
  return report.seed.months.filter((row) => row.month < cutoff && row.month.slice(5) === start.slice(5,7))
    .sort((a,b) => b.month.localeCompare(a.month)).slice(0,3);
}
export function calendarPlannerHref(workspace: string, country: Country, language: DemandQuery["language"], event: SeasonalEvent, product: string, report: DemandReport | null) {
  const date = event.start === event.end ? event.start : event.start + " to " + event.end;
  const extras: Record<string,string> = {country, language, season:event.season, occasion:event.title + " · " + date};
  if (product) extras.product = product;
  if (report?.seed && report.country === country && report.language === language) {
    extras.research = report.id;
    extras.keyword = report.seed.keyword;
  }
  return workspaceHref("campaigns/planner", workspace, extras);
}

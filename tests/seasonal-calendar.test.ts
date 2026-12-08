import test from "node:test";
import assert from "node:assert/strict";
import { calendarHistory, calendarPlannerHref, marketCalendarDay, upcomingSeasonalEvents } from "../src/lib/brands/seasonal-calendar";
import { demandMarkets, type DemandQuery, type DemandReport } from "../src/lib/brands/demand";

type Country = DemandQuery["country"];
function occasion(country: Country, name: string, today = "2027-01-01") {
  const row = upcomingSeasonalEvents(country, today).find((entry) => entry.title === name);
  assert.ok(row);
  return row;
}
test("2027 family dates match the eight country calendars, including movable observances", () => {
  const pairs: Record<Country,[string,string]> = {
    US:["05-09","06-20"], GB:["03-07","06-20"], CA:["05-09","06-20"],
    AU:["05-09","09-05"], NZ:["05-09","09-05"], DE:["05-09","05-06"],
    FR:["05-30","06-20"], IT:["05-09","03-19"],
  };
  for (const country of Object.keys(demandMarkets) as Country[]) {
    assert.equal(occasion(country, country === "GB" ? "Mothering Sunday" : "Mother's Day").start, "2027-" + pairs[country][0]);
    assert.equal(occasion(country, "Father's Day").start, "2027-" + pairs[country][1]);
  }
  assert.equal(occasion("FR","Mother's Day","2020-01-01").start,"2020-06-07"); // Pentecost fell on the last Sunday of May.
});
test("rolling calendar includes current windows, the next year, country-specific dates and shopping weekdays", () => {
  assert.equal(occasion("GB","Boxing Day","2026-12-25").start,"2026-12-26");
  assert.equal(occasion("US","New Year's Day","2026-12-31").start,"2027-01-01");
  assert.equal(occasion("US","Black Friday").start,"2027-11-26");
  assert.equal(occasion("US","Cyber Monday").start,"2027-11-29");
  assert.equal(occasion("AU","Summer collection planning").start,"2027-09-01");
  assert.equal(occasion("US","Summer collection planning").start,"2027-04-01");
  assert.equal(occasion("NZ","Christmas Day").season,"summer");
  assert.equal(occasion("NZ","Back-to-school planning","2027-01-20").end,"2027-01-31");
  assert.equal(occasion("NZ","Back-to-school planning").source,null);
  assert.equal(occasion("NZ","Back-to-school planning").kind,"Planning window");
  assert.ok(upcomingSeasonalEvents("US","2027-01-01").every((r) => r.title !== "Boxing Day"));
  const instant=new Date("2026-12-31T17:00:00Z");
  assert.equal(marketCalendarDay("NZ",instant),"2027-01-01");
  assert.equal(marketCalendarDay("US",instant),"2026-12-31");
});
const report: DemandReport = {
  id: "00000000-0000-4000-a000-000000000000", country:"GB", language:"en", source:"DataForSEO Labs",
  keyword:"knit", observedAt:"2026-12-04T10:00:00.000Z", related:[],
  seed:{ keyword:"knit", volume:null, difficulty:null, intent:null, updatedAt:null,
    months:[{month:"2025-12",volume:0},{month:"2026-12",volume:50},{month:"2025-11",volume:250}] },
};
test("calendar evidence respects country, language, retrieval date, completed month and real zero counts", () => {
  const result=calendarHistory(report,"GB","en","2027-12-25","2027-01-03");
  assert.deepEqual(result,[{month:"2025-12",volume:0}]);
  assert.deepEqual(calendarHistory(report,"US","en","2027-12-25","2027-01-03"),[]);
  assert.deepEqual(calendarHistory(report,"GB","de","2027-12-25","2027-01-03"),[]);
  assert.deepEqual(calendarHistory(null,"GB","en","2027-12-25","2027-01-03"),[]);
});
test("direct entry hands off market, season and dated occasion and attaches only matching evidence", () => {
  const event = occasion("AU","Australia Day");
  const url = new URL(calendarPlannerHref("space","AU","en",event,"sku",report),"https://local.invalid");
  assert.equal(url.pathname,"/brands/campaigns/planner");
  assert.deepEqual(Object.fromEntries(url.searchParams),{
    workspace:"space",country:"AU",language:"en",season:"summer",occasion:"Australia Day · 2027-01-26",product:"sku",
  });
  const matching = new URL(calendarPlannerHref("space","GB","en",occasion("GB","Mothering Sunday"),"",report),url);
  assert.equal(matching.searchParams.get("research"),report.id);
  assert.equal(matching.searchParams.get("keyword"),"knit");
  assert.equal(matching.searchParams.has("product"),false);
});

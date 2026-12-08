"use client";

import { useState } from "react";
import { demandMarkets, type DemandQuery, type DemandReport } from "@/lib/brands/demand";
import { calendarHistory, calendarPlannerHref, marketCalendarDay, upcomingSeasonalEvents, type SeasonalEvent } from "@/lib/brands/seasonal-calendar";
import Link from "./WorkspaceNavLink";
import css from "./Planner.module.css";

const display = new Intl.DateTimeFormat("en-GB", { day:"numeric", month:"short", year:"numeric", timeZone:"UTC" });
function dateLabel(value: string) { return display.format(new Date(value + "T00:00:00Z")); }

export default function SeasonalCalendar({ workspace, country, language, product, report, canEdit }: {
  workspace: string;
  country: DemandQuery["country"];
  language: DemandQuery["language"];
  product: string;
  report: DemandReport | null;
  canEdit: boolean;
}) {
  const [includedId, setIncludedId] = useState("");
  const today = marketCalendarDay(country);
  const occasions = upcomingSeasonalEvents(country, today);
  const matching = report?.seed && report.country === country && report.language === language ? report : null;
  const evidence = matching && includedId === matching.id ? matching : null;
  function entry(event: SeasonalEvent) {
    const history = calendarHistory(evidence, country, language, event.start, today);
    return <li key={event.title + event.start}>
      <strong>{event.title}</strong>
      <p>
        <time dateTime={event.start}>{dateLabel(event.start)}</time>
        {event.end !== event.start && <> – <time dateTime={event.end}>{dateLabel(event.end)}</time></>}
        {" · "}{event.kind}{event.source && <> · <a href={event.source} target="_blank" rel="noreferrer">Date source</a></>}
      </p>
      {evidence && <p className={css.note}>
        {history.length ? "Past searches in the starting month for “" + evidence.seed?.keyword + "” · " +
          history.map((row) => row.month + " · " + row.volume.toLocaleString("en-US")).join(" / ") :
          "No completed matching month in this report."}
      </p>}
      {canEdit && <Link href={calendarPlannerHref(workspace, country, language, event, product, evidence)}>
        Plan for {event.title}
      </Link>}
    </li>;
  }
  return <section aria-labelledby="seasonal-calendar">
    <h2 id="seasonal-calendar">Seasonal opportunity calendar</h2>
    <p>Upcoming occasions in {demandMarkets[country]} over the next year. Holiday entries show the occasion date. Collection and back-to-school windows are WearBrief planning suggestions. Local school terms vary.</p>
    {matching && <div>
      <label className={css.check}>
        <input type="checkbox" checked={!!evidence} onChange={(e) => setIncludedId(e.target.checked ? matching.id : "")}/>
        Include the saved report for “{matching.seed?.keyword}” in this campaign plan
      </label>
      {evidence && <small>{evidence.source} · {evidence.country} / {evidence.language} · retrieved {dateLabel(evidence.observedAt.slice(0,10))}. Monthly estimates describe the keyword across the full month.</small>}
    </div>}
    <ul className={css.list}>{occasions.slice(0,4).map(entry)}</ul>
    {occasions.length > 4 && <details>
      <summary>See {occasions.length - 4} more dates</summary>
      <ul className={css.list}>{occasions.slice(4).map(entry)}</ul>
    </details>}
  </section>;
}

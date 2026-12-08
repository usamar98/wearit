import { notFound } from "next/navigation";
import {
  AccountShell,
  pageUser,
  PrivateMetadata,
} from "@/lib/platform/account-ui";
import { isAdmin, adminDb } from "@/lib/platform/server";
import { keywordCluster } from "@/lib/seo/clusters";
import { growthEnabled } from "@/lib/growth/events";
import Link from "next/link";
export const dynamic = "force-dynamic";
export const metadata = { ...PrivateMetadata, title: "Organic acquisition" };
type Landing = {
  landing: string;
  cluster: string | null;
  sessions: number;
  visitors: number;
  signups: number;
  payers: number;
  net_cents: number;
  search_micros: number;
  generation_micros: number;
  impressions: number | null;
  clicks: number | null;
};
type Report = {
  landings: Landing[];
  events: Record<string, number>;
  purchases: number;
  subscription_starts: number;
  upgrades: number;
  returning_customers: number;
  search_from: string | null;
  search_to: string | null;
};
type InvoicedCost = {
  provider: string;
  service: string;
  first_month: string;
  last_month: string;
  months_reported: number;
  total_cents: number;
};
type VisitorDay = { day: string; visitors: number };
const dailyGoal = 100;
const pct = (n: number, d: number) =>
  d ? ((100 * n) / d).toFixed(1) + "%" : "Unavailable";
const money = (n: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 4,
  }).format(n);
export default async function GrowthReport() {
  const user = await pageUser("/admin/growth");
  if (!user || !isAdmin(user)) notFound();
  const db = adminDb();
  const [{ data, error }, invoiceResult,brandResult, dailyResult] = await Promise.all([
    db.rpc("wearit_growth_report"),
    db.rpc("wearit_provider_cost_summary"),
    db.rpc("brand_growth_report"),
    growthEnabled ? db.rpc("wearbrief_daily_visitors") : null,
  ]);
  const days: VisitorDay[] = dailyResult?.error ? [] : dailyResult?.data ?? [];
  const brandReport=brandResult.data as {events:Record<string,number>;sources:{source:string|null;medium:string|null;campaign:string|null;referral:string|null;sessions:number;test_purchases:number;live_purchases:number}[]}|null;
  const report: Report | null = error ? null : data;
  const invoiceCosts: InvoicedCost[] = invoiceResult.error ? [] : invoiceResult.data ?? [];
  const clusters = new Map<
    string,
    { visitors: number; signups: number; paid: number }
  >();
  for (const row of report?.landings ?? []) {
    const name = row.cluster || keywordCluster(row.landing);
    const c = clusters.get(name) || { visitors: 0, signups: 0, paid: 0 };
    c.visitors += Number(row.visitors);
    c.signups += Number(row.signups);
    c.paid += Number(row.payers);
    clusters.set(name, c);
  }
  return (
    <AccountShell label="Acquisition" title="Organic growth">
      <Link href="/admin">Back to administration</Link>
      <p>
        All-time first-touch attribution for visitors who opted in on this
        browser. Membership revenue uses verified payments less recorded
        refunds. Search and generation costs use the configured upper bounds for
        committed requests.
      </p>
      {!growthEnabled && <p>Optional visit measurement is currently off.</p>}
      {growthEnabled && (
        <section className="member-panel" aria-labelledby="daily-visitors">
          <h2 id="daily-visitors">Daily visitors</h2>
          {days.length ? <>
            <p><strong>{days[0].visitors} of {dailyGoal}</strong> visitors today. The count updates through midnight UTC.</p>
            <progress aria-label="Progress toward 100 visitors today" max={dailyGoal} value={Math.min(days[0].visitors, dailyGoal)} />
            <table>
              <caption>Distinct browsers that opted in and started a session each day, across all channels.</caption>
              <thead><tr><th scope="col">Date (UTC)</th><th scope="col">Visitors</th></tr></thead>
              <tbody>{days.map(({ day, visitors }) => <tr key={day}>
                <th scope="row"><time dateTime={day}>{day}</time></th><td>{visitors}</td>
              </tr>)}</tbody>
            </table>
          </> : <p>Daily counts are unavailable. Check the daily visitor report migration and database connection.</p>}
        </section>
      )}
      {!report ? (
        <p>
          Growth metrics are unavailable. Check the growth migration and
          database connection.
        </p>
      ) : (
        <>
          <section className="member-panel">
            <h2>Organic landing pages</h2>
            {report.landings.length ? (
              <div style={{ overflowX: "auto" }}>
                <table>
                  <thead>
                    <tr>
                      {[
                        "Landing page",
                        "Organic sessions",
                        "First-time visitors",
                        "Signups",
                        "Signup rate",
                        "Paying visitors",
                        "Paid rate",
                        "Net revenue",
                        "Shopping cost estimate",
                        "Generation cost estimate",
                        "Impressions",
                        "Clicks",
                        "CTR",
                      ].map((h) => (
                        <th key={h} scope="col">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.landings.map((r) => (
                      <tr key={r.landing}>
                        <th scope="row">{r.landing}</th>
                        {[
                          r.sessions,
                          r.visitors,
                          r.signups,
                          pct(r.signups, r.visitors),
                          r.payers,
                          pct(r.payers, r.visitors),
                          money(r.net_cents / 100),
                          money(r.search_micros / 1e6),
                          money(r.generation_micros / 1e6),
                          r.impressions ?? "Unavailable",
                          r.clicks ?? "Unavailable",
                          r.impressions !== null && r.clicks !== null
                            ? pct(r.clicks, r.impressions)
                            : "Unavailable",
                        ].map((v, i) => (
                          <td key={i}>{v}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No consented organic traffic or imported search data yet.</p>
            )}
            <p>
              {report.search_from
                ? "Imported Google Web search data spans " +
                  report.search_from +
                  " through " +
                  report.search_to +
                  "."
                : "Search impressions, clicks and CTR are unavailable until verified Search Console data is imported."}
            </p>
          </section>
          <section className="member-panel">
            <h2>Conversion by keyword cluster</h2>
            <p>
              Clusters use the topic of the landing page. Individual search
              queries are private.
            </p>
            {clusters.size ? (
              <ol>
                {[...clusters]
                  .sort(
                    ([, a], [, b]) =>
                      b.paid / (b.visitors || 1) - a.paid / (a.visitors || 1) ||
                      b.visitors - a.visitors,
                  )
                  .map(([name, c]) => (
                    <li key={name}>
                      {name} · {c.visitors} visitors · {c.signups} registrations
                      · {c.paid} payers · paid rate {pct(c.paid, c.visitors)}
                    </li>
                  ))}
              </ol>
            ) : (
              <p>Awaiting acquisition data.</p>
            )}
          </section>
          <section className="member-panel">
            <h2>Consented funnel across all channels</h2>
            <dl>
              {Object.entries({
                ...report.events,
                verified_payments: report.purchases,
                first_paid_subscriptions: report.subscription_starts,
                paid_tier_upgrades: report.upgrades,
                returning_paying_customers: report.returning_customers,
              }).map(([name, value]) => (
                <div key={name}>
                  <dt>{name.replaceAll("_", " ")}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <p>
              Returning customers visited in a new measured session after their
              first payment. Renewals count as payments. Each first subscription
              or upward tier change counts once.
            </p>
          </section>
        </>
      )}
      <section className="member-panel">
        <h2>WearBrief for Brands acquisition</h2>
        {brandReport ? <><p>Consented business funnel activity. Test checkouts and live purchases are counted separately.</p>
          <dl>{Object.entries(brandReport.events).map(([name,count])=><div key={name}><dt>{name.replaceAll("_"," ")}</dt><dd>{count}</dd></div>)}</dl>
          {brandReport.sources.length>0&&<><h3>Campaign and referral attribution</h3><ul>{brandReport.sources.map((s,i)=><li key={i}>{[s.source,s.medium,s.campaign,s.referral].filter(Boolean).join(" · ")} — {s.sessions} sessions, {s.live_purchases ?? 0} live purchases, {s.test_purchases} test purchases</li>)}</ul></>}
        </>:<p>Business acquisition data is unavailable.</p>}
      </section>
      <section className="member-panel">
        <h2>Invoiced provider costs</h2>
        <p>These monthly USD totals cover WearBrief across all acquisition channels. Each row includes only months with imported invoices.</p>
        {invoiceCosts.length ? (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead><tr>
                <th scope="col">Provider</th><th scope="col">Service</th>
                <th scope="col">First month</th><th scope="col">Last month</th>
                <th scope="col">Months reported</th><th scope="col">Invoiced total</th>
              </tr></thead>
              <tbody>{invoiceCosts.map((row) => (
                <tr key={row.provider + "/" + row.service}>
                  <th scope="row">{row.provider}</th><td>{row.service}</td>
                  <td>{row.first_month.slice(0, 7)}</td><td>{row.last_month.slice(0, 7)}</td>
                  <td>{row.months_reported}</td><td>{money(row.total_cents / 100)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : (
          <p>{invoiceResult.error
            ? "Unavailable. Check the invoice migration and database connection."
            : "Unavailable. Import invoice-confirmed monthly provider totals to see actual costs."}</p>
        )}
      </section>
    </AccountShell>
  );
}

import { notFound } from "next/navigation";
import Link from "next/link";
import {
  AccountShell,
  PrivateMetadata,
  pageUser,
} from "@/lib/platform/account-ui";
import { isAdmin, adminDb } from "@/lib/platform/server";
import { getCampaign } from "@/lib/platform/campaign";
import { campaignIds, campaigns } from "@/lib/campaigns";
export const metadata = { ...PrivateMetadata, title: "Administration" };
export const dynamic = "force-dynamic";
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const user = await pageUser("/admin");
  if (!user || !isAdmin(user.id)) notFound();
  const db = adminDb(),
    [metrics, settings, failures, reports, campaign] = await Promise.all([
      db.rpc("wearit_admin_metrics"),
      db.from("app_settings").select("key,value"),
      db
        .from("tryon_jobs")
        .select("id,status,updated_at")
        .in("status", ["failed", "review"])
        .order("updated_at", { ascending: false })
        .limit(15),
      db
        .from("share_reports")
        .select("share_id,created_at")
        .is("reviewed_at", null)
        .order("created_at", { ascending: false })
        .limit(20),
      getCampaign(),
    ]);
  if (metrics.error || failures.error || settings.error || reports.error)
    throw new Error("Admin dashboard unavailable");
  const config = Object.fromEntries(
      settings.data.map((row) => [row.key, row.value]),
    ),
    s = metrics.data as Record<string, number>;
  const currency = (cents: number) => `$${(cents / 100).toFixed(2)}`;
  const stats = [
    ["Registered users", s.users],
    ["Paying customers", s.paying],
    ["Active subscriptions", s.subs],
    ["Gross receipts", currency(s.gross)],
    ["Refunds", currency(s.refunds)],
    ["Shopping requests", s.search],
    ["Virtual fitting requests", s.tryon],
    ["Completed fittings", s.completed],
    ["Failed fittings", s.failed],
    ["Reserved provider spend", currency(s.cost / 10000)],
    ["Credits consumed", s.consumed],
    [
      "Free-to-paid conversion",
      s.users ? `${((s.paying / s.users) * 100).toFixed(1)}%` : "0%",
    ],
    ["Attributed signups", s.referred],
    ["Attributed paying customers", s.referred_paid],
    ["Shared looks and polls", s.shares],
    ["Share page visits", s.visits],
    ["Outfit votes", s.votes],
  ];
  const { notice } = await searchParams;
  return (
    <AccountShell label="WearBrief operations" title="Administration">
      {notice && (
        <p className="member-note" role="status">
          {notice}
        </p>
      )}
      <Link href="/admin/growth">Open organic growth report</Link>
      <div className="member-grid">
        {stats.map(([label, value]) => (
          <div className="member-stat" key={label}>
            <strong>{value}</strong>
            {label}
          </div>
        ))}
      </div>
      <section className="member-panel">
        <h2>Provider controls</h2>
        <p>
          A lower daily cap applies immediately to new reservations. Promotion
          quotas require the free try-on feature to be enabled in deployment
          settings.
        </p>
        <form
          className="member-form"
          action="/api/account/admin-settings"
          method="post"
        >
          <label>
            Daily provider cap (USD)
            <input
              type="number"
              step=".01"
              min="0"
              max={process.env.DAILY_API_BUDGET_USD || 0}
              name="cap"
              required
              defaultValue={
                config.daily_cap_micros !== undefined
                  ? Number(config.daily_cap_micros) / 1e6
                  : process.env.DAILY_API_BUDGET_USD || 0
              }
            />
          </label>
          <label>
            Daily promotional fittings
            <input
              name="quota"
              type="number"
              step="1"
              min="0"
              max="10000"
              defaultValue={Number(config.daily_promo_quota || 0)}
              required
            />
          </label>
          <label>
            Campaign
            <select name="campaign" defaultValue={campaign}>
              {campaignIds.map((id) => (
                <option key={id} value={id}>
                  {campaigns[id].title}
                </option>
              ))}
            </select>
          </label>
          {["search", "tryon", "ai"].map((kind) => (
            <label key={kind}>
              {kind === "search"
                ? "Shopping search"
                : kind === "tryon"
                  ? "Virtual fittings"
                  : "AI styling"}
              <select
                name={kind}
                defaultValue={String(config["enabled_" + kind] !== false)}
              >
                <option value="true">Enabled</option>
                <option value="false">Paused</option>
              </select>
            </label>
          ))}
          <button className="button">Save settings</button>
        </form>
      </section>
      <section className="member-panel">
        <h2>Provider configuration</h2>
        <p>
          Configuration state is checked locally. Provider availability is
          confirmed by a successful request.
        </p>
        <ul>
          {[
            [
              "Shopping",
              process.env.SERPAPI_API_KEY ||
                (process.env.DATAFORSEO_LOGIN &&
                  process.env.DATAFORSEO_PASSWORD),
            ],
            ["fal (personal try-on)", process.env.FAL_KEY],
            ["Gemini", process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL],
            ["Stripe webhook", process.env.STRIPE_WEBHOOK_SECRET],
          ].map(([name, value]) => (
            <li key={name}>
              {name} · {value ? "Configured" : "Awaiting configuration"}
            </li>
          ))}
        </ul>
      </section>
      <section className="member-panel">
        <h2>Fitting jobs needing review</h2>
        {failures.data.length ? (
          <ul>
            {failures.data.map((row) => (
              <li key={row.id}>
                {row.id} · {row.status} · {row.updated_at.slice(0, 10)}
              </li>
            ))}
          </ul>
        ) : (
          <p>No failed or flagged jobs.</p>
        )}
      </section>
      <section className="member-panel">
        <h2>Reported shares</h2>
        {reports.data.length ? (
          reports.data.map((row) => (
            <form
              action="/api/account/moderate"
              method="post"
              key={row.share_id}
              className="member-form"
            >
              <span>
                {row.share_id} · reported {row.created_at.slice(0, 10)}
              </span>
              <input name="share" type="hidden" value={row.share_id} />
              <button name="decision" value="revoke" className="button">
                Revoke share
              </button>
              <button
                name="decision"
                value="dismiss"
                className="button secondary"
              >
                Dismiss report
              </button>
            </form>
          ))
        ) : (
          <p>No open reports.</p>
        )}
      </section>
    </AccountShell>
  );
}

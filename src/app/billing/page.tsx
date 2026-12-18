import { getLocale } from "@/lib/i18n/server";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import {
  AccountShell,
  AccountNav,
  PrivateMetadata,
  SetupNote,
  pageUser,
} from "@/lib/platform/account-ui";
import { userDb } from "@/lib/platform/server";
import { membershipPurchases, plans } from "@/lib/platform/plans";
export const metadata = { ...PrivateMetadata, title: "Membership and billing" };
export const dynamic = "force-dynamic";
export default async function Billing({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; payment?: string; notice?: string }>;
}) {
  const { t: tr } = await getLocale();
  const { plan: requested, payment, notice } = await searchParams;
  const params = new URLSearchParams();
  if (typeof requested === "string") params.set("plan", requested);
  if (payment === "received" || payment === "cancelled")
    params.set("payment", payment);
  const user = await pageUser("/billing" + (params.size ? "?" + params : ""));
  if (!user)
    return (
      <AccountShell
        label={tr("Your account")}
        title={tr("Membership & billing")}
      >
        <SetupNote />
      </AccountShell>
    );
  const db = await userDb(),
    [profile, history, subs] = await Promise.all([
      db
        .from("profiles")
        .select("stripe_customer_id")
        .eq("user_id", user.id)
        .single(),
      db
        .from("payment_fulfillments")
        .select("id,plan,amount_cents,created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
      db
        .from("subscriptions")
        .select("plan,status,ends_at")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(1),
    ]);
  if (profile.error || history.error || subs.error)
    throw new Error("Billing history unavailable");
  const options = membershipPurchases(),
    sub = subs.data[0],
    billingReady = Boolean(process.env.STRIPE_SECRET_KEY);
  return (
    <AccountShell label={tr("Your account")} title={tr("Membership & billing")}>
      <AccountNav />
      <div className="member-links">
        <Link href="/brands/billing">{tr("Business billing")}</Link>
      </div>
      {notice && (
        <p role="status" className="member-note">
          {notice}
        </p>
      )}
      {payment === "received" && (
        <p role="status" className="member-note">
          {tr(
            "Checkout finished. Your payment history updates after Stripe confirms payment.",
          )}
        </p>
      )}
      {payment === "cancelled" && (
        <p className="member-note">
          {tr("Checkout was closed. You can reopen your selected plan below.")}
        </p>
      )}
      <section className="member-panel">
        <h2>
          {sub
            ? `${plans.find((p) => p.id === sub.plan)?.name || "WearBrief"} membership`
            : tr("Your membership")}
        </h2>
        <p>
          {sub
            ? `Your subscription is ${sub.status}.`
            : tr("You have no subscription on record.")}
        </p>
        {profile.data.stripe_customer_id &&
          process.env.STRIPE_PORTAL_CONFIGURATION_ID && (
            <form action="/api/billing/portal" method="post">
              <button className="button secondary">
                {tr("Manage billing and invoices")}
              </button>
            </form>
          )}
      </section>
      <section className="member-panel">
        <h2>{requested ? tr("Your selected plan") : tr("Choose a plan")}</h2>
        {billingReady && options.length ? (
          options
            .filter((p) => !requested || p.id === requested)
            .map((p) => (
              <form
                key={p.id}
                action="/api/billing/checkout"
                method="post"
                className="member-form"
              >
                <h3>{p.name}</h3>
                <p>
                  ${p.price}{" "}
                  {p.recurring
                    ? `per ${p.term}, automatically renewed until cancellation.`
                    : tr("once.")}
                </p>
                <input type="hidden" name="plan" value={p.id} />
                <input type="hidden" name="requestKey" value={randomUUID()} />
                <button className="button">{tr("Continue to Stripe")}</button>
              </form>
            ))
        ) : (
          <p className="member-note">
            {tr("No personal payment options are currently available.")}
          </p>
        )}
        {requested && !options.some((p) => p.id === requested) && (
          <p>{tr("This plan is currently unavailable for checkout.")}</p>
        )}
        {requested && (
          <Link href="/billing">{tr("View all personal billing options")}</Link>
        )}
      </section>
      <section className="member-panel">
        <h2>{tr("Payment history")}</h2>
        {history.data.length ? (
          <ul className="member-history">
            {history.data.map((row) => (
              <li key={row.id}>
                <span>
                  {plans.find((p) => p.id === row.plan)?.name ||
                    tr("Credit pack")}
                </span>
                <span>
                  ${(row.amount_cents / 100).toFixed(2)} {tr("paid")}
                </span>
                <span>
                  {new Date(row.created_at).toLocaleDateString("en-US", {
                    timeZone: "UTC",
                  })}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>{tr("You have no recorded WearBrief payments.")}</p>
        )}
      </section>
    </AccountShell>
  );
}

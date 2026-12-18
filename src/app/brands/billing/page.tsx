import { getLocale } from "@/lib/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BusinessPricing } from "@/components/brands/BusinessPricing";
import MicroBillingStart from "@/components/brands/MicroBillingStart";
import { brandCheckoutAvailability } from "@/lib/brands/billing-mode";
import { readMemberWallet } from "@/lib/brands/credits";
import { isStudioOffer, studioMembershipTier } from "@/lib/brands/studio-plans";
import {
  AccountShell,
  pageUser,
  PrivateMetadata,
  SetupNote,
} from "@/lib/platform/account-ui";
import { adminDb } from "@/lib/platform/server";

export const metadata = { ...PrivateMetadata, title: "Business billing" };
export const dynamic = "force-dynamic";

type Membership = {
  workspace_id: string;
  role: "owner" | "editor" | "viewer";
  brand_workspaces: { name: string; owner_id: string };
};

export default async function BusinessBilling({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t, locale } = await getLocale();
  function membership(tier: string | null, period: string) {
    if (period === "lifetime") return t("Lifetime access");
    if (!tier)
      return t(period === "monthly" ? "Business monthly" : "Business yearly");
    return [
      tier[0].toUpperCase() + tier.slice(1),
      t(period === "monthly" ? "Monthly" : "Yearly"),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const query = await searchParams;
  const requested = query.workspace;
  if (requested !== undefined && !z.uuid().safeParse(requested).success)
    notFound();
  const plan = isStudioOffer(query.plan) ? query.plan : "";
  const params = new URLSearchParams();
  if (typeof requested === "string") params.set("workspace", requested);
  if (plan) params.set("plan", plan);
  if (query.checkout === "returned" || query.checkout === "cancelled")
    params.set("checkout", query.checkout);
  const user = await pageUser(
    "/brands/billing" + (params.size ? "?" + params : ""),
  );
  if (!user)
    return (
      <AccountShell label={t("Your account")} title={t("Business billing")}>
        <SetupNote />
      </AccountShell>
    );

  const rows = await adminDb()
    .from("brand_members")
    .select("workspace_id,role,brand_workspaces!inner(name,owner_id)")
    .eq("user_id", user.id)
    .order("workspace_id");
  if (rows.error)
    throw new Error("Business billing is temporarily unavailable.");
  const memberships = (rows.data ?? []) as unknown as Membership[];
  const selected = requested
    ? memberships.find((m) => m.workspace_id === requested)
    : (memberships.find((m) => m.role === "owner") ?? memberships[0]);
  if (requested && !selected) notFound();
  const wallet = selected
    ? await readMemberWallet(
        selected.brand_workspaces.owner_id,
        selected.role,
        user,
      )
    : null;
  const owner =
    selected?.role === "owner" &&
    selected.brand_workspaces.owner_id === user.id;

  return (
    <AccountShell label={t("Your account")} title={t("Business billing")}>
      <div className="member-links">
        <Link
          href={
            selected
              ? "/brands/dashboard?workspace=" + selected.workspace_id
              : "/brands/dashboard"
          }
        >
          {t("Open studio")}
        </Link>
        <Link href="/account">{t("Account")}</Link>
        <Link href="/billing">{t("Personal billing")}</Link>
      </div>
      {typeof query.notice === "string" && (
        <p className="member-note" role="status">
          {t(query.notice)}
        </p>
      )}
      {query.checkout === "returned" && (
        <p className="member-note" role="status">
          {t("Your payment history updates after Stripe confirms payment.")}
        </p>
      )}
      {query.checkout === "cancelled" && (
        <p className="member-note" role="status">
          {t(
            "Checkout was closed. You can return to your payment options below.",
          )}
        </p>
      )}
      {memberships.length > 1 && (
        <nav className="member-links" aria-label={t("Billing accounts")}>
          {memberships.map((m) => (
            <Link
              key={m.workspace_id}
              aria-current={m === selected ? "page" : undefined}
              href={"/brands/billing?workspace=" + m.workspace_id}
            >
              {m.brand_workspaces.name}
            </Link>
          ))}
        </nav>
      )}
      {selected && wallet ? (
        <>
          <section className="member-panel">
            <h2>{selected.brand_workspaces.name}</h2>
            <p>
              {wallet.complimentary
                ? t("Complimentary account")
                : wallet.offer
                  ? membership(wallet.studioTier, wallet.offer)
                  : wallet.plan
                    ? "Brand " + wallet.plan
                    : t("No active membership")}
            </p>
          </section>
          {owner ? (
            <>
              {!wallet.complimentary && (
                <BusinessPricing
                  selected={plan || undefined}
                  checkout={{
                    activeTier: wallet.studioTier,
                    workspaceId: selected.workspace_id,
                    owner,
                    activeOffer: wallet.offer,
                    ...brandCheckoutAvailability(user.id),
                  }}
                />
              )}
              <section className="member-panel">
                <h2>{t("Payment history")}</h2>
                {wallet.purchases.length ? (
                  <ul className="member-history">
                    {wallet.purchases.map((purchase) => (
                      <li key={purchase.id}>
                        <span>
                          {purchase.offer
                            ? membership(
                                studioMembershipTier(purchase),
                                purchase.offer,
                              )
                            : "Brand " + purchase.plan}
                        </span>
                        <span>
                          {new Date(purchase.purchased_at).toLocaleDateString(
                            locale,
                            { timeZone: "UTC" },
                          )}{" "}
                          ·{" "}
                          {purchase.state === "active"
                            ? t("Active")
                            : t("On hold")}
                        </span>
                        <form action="/api/brands/billing/portal" method="post">
                          <input
                            type="hidden"
                            name="workspaceId"
                            value={selected.workspace_id}
                          />
                          <input
                            type="hidden"
                            name="purchaseId"
                            value={purchase.id}
                          />
                          <button className="button secondary">
                            {t("Billing portal")}
                          </button>
                        </form>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>{t("No purchases recorded.")}</p>
                )}
              </section>
            </>
          ) : (
            <p>{t("The owner manages payments for this billing account.")}</p>
          )}
        </>
      ) : (
        <MicroBillingStart plan={plan} />
      )}
    </AccountShell>
  );
}

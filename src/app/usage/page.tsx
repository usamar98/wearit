import Link from "next/link";
import {
  AccountShell,
  AccountNav,
  PrivateMetadata,
  SetupNote,
  pageUser,
} from "@/lib/platform/account-ui";
import { userDb } from "@/lib/platform/server";
import { syncCredits } from "@/lib/platform/credits";
import { summarizeBalances } from "@/lib/platform/balance";
export const metadata = { ...PrivateMetadata, title: "Credits and usage" };
export const dynamic = "force-dynamic";
export default async function Usage() {
  const user = await pageUser("/usage");
  if (!user)
    return (
      <AccountShell label="Your account" title="Credits & usage">
        <SetupNote />
      </AccountShell>
    );
  await syncCredits(user.id);
  const db = await userDb(),
    [balances, activity] = await Promise.all([
      db.from("credit_balances").select("*").eq("user_id", user.id),
      db
        .from("credit_transactions")
        .select("id,kind,status,created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
  if (balances.error || activity.error)
    throw new Error("Credit history unavailable");
  const amount = summarizeBalances(balances.data);
  return (
    <AccountShell label="Your account" title="Credits & usage">
      <AccountNav />
      <div className="member-grid">
        <div className="member-stat">
          <strong>{amount.search}</strong>Shopping searches
          <small>
            {" "}
            · {amount.recurringSearch} recurring, {amount.purchasedSearch}{" "}
            purchased, {amount.freeSearch} free
          </small>
        </div>
        <div className="member-stat">
          <strong>{amount.tryon}</strong>Virtual fittings
          <small>
            {" "}
            · {amount.recurringTryon} recurring, {amount.purchasedTryon}{" "}
            purchased
          </small>
        </div>
      </div>
      <section className="member-panel">
        <h2>Recent activity</h2>
        <p>
          One shopping credit covers one external search. Confirmed failed
          requests release their reserved credit.
        </p>
        {activity.data.length ? (
          <ul className="member-history">
            {activity.data.map((row) => (
              <li key={row.id}>
                <span>
                  {row.kind === "ai"
                    ? "Styling analysis"
                    : row.kind === "search"
                      ? "Shopping search"
                      : "Virtual fitting"}
                </span>
                <span>{row.status}</span>
                <time>
                  {new Date(row.created_at).toLocaleDateString("en-US", {
                    timeZone: "UTC",
                  })}
                </time>
              </li>
            ))}
          </ul>
        ) : (
          <p>Your first search or fitting will appear here.</p>
        )}
        <Link href="/billing" className="button secondary">
          Manage personal billing
        </Link>
      </section>
    </AccountShell>
  );
}

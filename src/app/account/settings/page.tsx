import {
  AccountShell,
  AccountNav,
  PrivateMetadata,
  SetupNote,
  pageUser,
} from "@/lib/platform/account-ui";
import { userDb } from "@/lib/platform/server";
export const metadata = { ...PrivateMetadata, title: "Account settings" };
export const dynamic = "force-dynamic";
export default async function Settings({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const user = await pageUser("/account/settings");
  if (!user)
    return (
      <AccountShell label="Your WearBrief account" title="Account settings">
        <SetupNote />
      </AccountShell>
    );
  const db = await userDb();
  const [{ data }, { data: closure }] = await Promise.all([
      db
        .from("profiles")
        .select("display_name")
        .eq("user_id", user.id)
        .single(),
      db
        .from("brand_account_closures")
        .select("id,status,requested_at")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]),
    { notice } = await searchParams;
  return (
    <AccountShell label="Your WearBrief account" title="Account settings">
      <AccountNav />
      {notice && (
        <p role="status" className="member-note">
          {notice}
        </p>
      )}
      <section className="member-panel">
        <h2>Profile</h2>
        <form
          className="member-form"
          action="/api/account/profile"
          method="post"
        >
          <label>
            Display name
            <input
              autoComplete="name"
              name="name"
              defaultValue={data?.display_name ?? ""}
              maxLength={80}
            />
          </label>
          <button className="button">Save profile</button>
        </form>
      </section>
      <section className="member-panel">
        <h2>Change password</h2>
        <form
          className="member-form"
          action="/api/account/password"
          method="post"
        >
          <label>
            New password
            <input
              autoComplete="new-password"
              name="password"
              type="password"
              minLength={10}
              maxLength={128}
              required
            />
          </label>
          <button className="button secondary">Update password</button>
        </form>
      </section>
      <section className="member-panel">
        {closure &&
          ["review_requested", "in_review"].includes(closure.status) && (
            <p role="status" className="member-note">
              Business erasure{" "}
              {closure.status === "in_review" ? "in review" : "requested"} on{" "}
              {closure.requested_at.slice(0, 10)}. Reference {closure.id}.
            </p>
          )}
        <details>
          <summary>Delete account</summary>
          <p>
            Deleting a personal account cancels its WearBrief subscriptions and
            removes private photos, saved looks and shared links. Financial
            records are retained for accounting. If this account has business
            records, your confirmation opens a private erasure request so WearBrief
            can review workspace ownership, files and billing together.
          </p>
          <form
            className="member-form"
            action="/api/account/delete"
            method="post"
          >
            <label>
              Current password
              <input
                type="password"
                autoComplete="current-password"
                name="password"
                required
              />
            </label>
            <label>
              Type DELETE to confirm
              <input
                name="confirm"
                required
                pattern="DELETE"
                autoComplete="off"
              />
            </label>
            <button className="button secondary">
              Request account deletion
            </button>
          </form>
        </details>
      </section>
    </AccountShell>
  );
}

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
      <AccountShell label="Your WearIt account" title="Account settings">
        <SetupNote />
      </AccountShell>
    );
  const { data } = await (await userDb())
      .from("profiles")
      .select("display_name")
      .eq("user_id", user.id)
      .single(),
    { notice } = await searchParams;
  return (
    <AccountShell label="Your WearIt account" title="Account settings">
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
        <details>
          <summary>Delete account</summary>
          <p>
            Deleting your account cancels your WearIt subscriptions, removes
            your private photos and saved looks, and revokes shared links.
            Financial records are retained for accounting.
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
              Permanently delete account
            </button>
          </form>
        </details>
      </section>
    </AccountShell>
  );
}

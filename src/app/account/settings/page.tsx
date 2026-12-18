import { getLocale } from "@/lib/i18n/server";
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
  const { t } = await getLocale();
  const user = await pageUser("/account/settings");
  if (!user)
    return (
      <AccountShell
        label={t("Your WearBrief account")}
        title={t("Account settings")}
      >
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
    <AccountShell
      label={t("Your WearBrief account")}
      title={t("Account settings")}
    >
      <AccountNav />
      {notice && (
        <p role="status" className="member-note">
          {t(notice)}
        </p>
      )}
      <section className="member-panel">
        <h2>{t("Profile")}</h2>
        <form
          className="member-form"
          action="/api/account/profile"
          method="post"
        >
          <label>
            {t("Display name")}
            <input
              autoComplete="name"
              name="name"
              defaultValue={data?.display_name ?? ""}
              maxLength={80}
            />
          </label>
          <button className="button">{t("Save profile")}</button>
        </form>
      </section>
      <section className="member-panel">
        <h2>{t("Change password")}</h2>
        <form
          className="member-form"
          action="/api/account/password"
          method="post"
        >
          <label>
            {t("New password")}
            <input
              autoComplete="new-password"
              name="password"
              type="password"
              minLength={10}
              maxLength={128}
              required
            />
          </label>
          <button className="button secondary">{t("Update password")}</button>
        </form>
      </section>
      <section className="member-panel">
        {closure &&
          ["review_requested", "in_review"].includes(closure.status) && (
            <p role="status" className="member-note">
              {t("Business erasure")}{" "}
              {closure.status === "in_review" ? t("in review") : t("requested")}{" "}
              {t("on")} {closure.requested_at.slice(0, 10)}
              {t(". Reference")} {closure.id}.
            </p>
          )}
        <details>
          <summary>{t("Delete account")}</summary>
          <p>
            {t(
              "Deleting your account cancels personal subscriptions and removes private account data. WearBrief retains financial records for accounting. If you have business records, WearBrief will review your request before deletion.",
            )}
          </p>
          <form
            className="member-form"
            action="/api/account/delete"
            method="post"
          >
            <label>
              {t("Current password")}
              <input
                type="password"
                autoComplete="current-password"
                name="password"
                required
              />
            </label>
            <label>
              {t("Type DELETE to confirm")}
              <input
                name="confirm"
                required
                pattern="DELETE"
                autoComplete="off"
              />
            </label>
            <button className="button secondary">
              {t("Request account deletion")}
            </button>
          </form>
        </details>
      </section>
    </AccountShell>
  );
}

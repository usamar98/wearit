import { getLocale } from "@/lib/i18n/server";
import Link from "next/link";
import Image from "next/image";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { authConfigured, PlatformError, requireUser, userDb } from "./server";
import "./account.css";
import { safeNext } from "./auth-navigation";
import styles from "./auth-form.module.css";
export function AccountShell({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="page-shell member-shell">
      <p className="eyebrow">{label}</p>
      <h1>{title}</h1>
      {children}
    </section>
  );
}
export const PrivateMetadata = {
  robots: { index: false, follow: false },
  referrer: "same-origin" as const,
};
export async function AccountNav() {
  const { t } = await getLocale();
  return (
    <nav aria-label={t("Your account")} className="member-nav">
      <Link href="/account">{t("Profile")}</Link>
      <Link href="/billing">{t("Billing")}</Link>
      <Link href="/account/settings">{t("Settings")}</Link>
    </nav>
  );
}
export async function pageUser(next: string) {
  if (!authConfigured()) return null;
  try {
    return await requireUser();
  } catch (error) {
    if (error instanceof PlatformError && error.status === 401)
      redirect(`/login?next=${encodeURIComponent(next)}`);
    throw error;
  }
}
export async function SetupNote() {
  const { t } = await getLocale();
  return (
    <p className="member-note" role="status">
      {t("Account access is temporarily unavailable. Please try again later.")}
    </p>
  );
}
export async function LoginForm({
  signup,
  query,
}: {
  signup: boolean;
  query: Record<string, string | string[] | undefined>;
}) {
  const { t } = await getLocale();
  const next = safeNext(query.next);
  const configured = authConfigured();
  const recovery = query.mode === "reset" && !signup;
  if (configured && !recovery) {
    const jar = await cookies();
    if (
      jar.getAll().some(({ name }) => /^sb-.+-auth-token(?:\.\d+)?$/.test(name))
    ) {
      const db = await userDb();
      const { data } = await db.auth.getUser();
      if (data.user) redirect(next);
    }
  }
  const action = signup ? "signup" : recovery ? "reset" : "login";
  const nextParam = "next=" + encodeURIComponent(next);
  const heading = recovery
    ? "Reset your password"
    : signup
      ? "Create your account"
      : "Welcome back";
  const description = recovery
    ? "Enter your email and we’ll send you a reset link."
    : next.startsWith("/brands/dashboard")
      ? "Continue to your fashion studio with Google or email."
      : signup
        ? "Register with Google or your email address."
        : "Sign in to manage your WearBrief account and billing.";

  return (
    <section className={styles.page} aria-labelledby="account-heading">
      <div className={styles.editorial} aria-hidden="true">
        <Image
          src="/editorial/off-duty.webp"
          alt=""
          fill
          sizes="(max-width: 760px) 0px, 44vw"
        />
      </div>
      <div className={styles.formColumn}>
        <div className={styles.formInner}>
          <h1 id="account-heading">{t(heading)}</h1>
          <p className={styles.description}>{t(description)}</p>
          {typeof query.notice === "string" && (
            <p className={styles.notice} role="status">
              {t(query.notice)}
            </p>
          )}
          {!configured && (
            <p className={styles.notice} role="status">
              {t(
                "Account access is temporarily unavailable. Please try again later.",
              )}
            </p>
          )}
          {!recovery && (
            <>
              <form
                className={styles.social}
                action={`/auth/google?${nextParam}&entry=${action}`}
                method="post"
              >
                <button
                  type="submit"
                  name="adult"
                  value="yes"
                  className={styles.google}
                  disabled={!configured}
                  aria-describedby="google-terms"
                >
                  <svg
                    viewBox="0 0 48 48"
                    width="20"
                    height="20"
                    aria-hidden="true"
                  >
                    <path
                      fill="#4285F4"
                      d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24v7.42h11a9.4 9.4 0 0 1-4.08 6.17v5.13h6.6c3.86-3.56 6.09-8.81 6.09-14.8Z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 44c5.5 0 10.1-1.82 13.52-4.74l-6.6-5.13c-1.83 1.23-4.19 1.97-6.92 1.97-5.32 0-9.84-3.6-11.46-8.44H5.73v5.27A20.4 20.4 0 0 0 24 44Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M12.54 27.66a12.4 12.4 0 0 1 0-7.32v-5.27H5.73a20 20 0 0 0 0 17.86Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M24 11.9c3 0 5.7 1.04 7.82 3.1l5.86-5.86C34.1 5.8 29.5 4 24 4A20.4 20.4 0 0 0 5.73 15.07l6.81 5.27C14.16 15.5 18.68 11.9 24 11.9Z"
                    />
                  </svg>
                  {t("Continue with Google")}
                </button>
                <small id="google-terms" className={styles.finePrint}>
                  {t(
                    "By continuing with Google, you confirm you are 18 or older and accept our",
                  )}{" "}
                  <Link href="/terms">{t("Terms")}</Link> {t("and")}{" "}
                  <Link href="/privacy">{t("Privacy Policy")}</Link>.
                </small>
              </form>
              <div className={styles.divider}>{t("or use email")}</div>
            </>
          )}
          <form
            className={styles.credentials}
            action={`/auth/${action}`}
            method="post"
          >
            <input type="hidden" name="next" value={next} />
            <label>
              {t("Email address")}
              <input
                name="email"
                autoComplete="email"
                type="email"
                required
                maxLength={254}
              />
            </label>
            {!recovery && (
              <div>
                <label>
                  {t("Password")}
                  <input
                    name="password"
                    autoComplete={signup ? "new-password" : "current-password"}
                    type="password"
                    minLength={signup ? 10 : 1}
                    required
                    maxLength={128}
                    aria-describedby={signup ? "password-hint" : undefined}
                  />
                </label>
                {signup && (
                  <small id="password-hint" className={styles.hint}>
                    {t("Use at least 10 characters.")}
                  </small>
                )}
              </div>
            )}
            {signup && (
              <>
                <label className={styles.consent}>
                  <input type="checkbox" name="adult" value="yes" required />{" "}
                  {t("I confirm I am 18 or older.")}
                </label>
                <small className={styles.finePrint}>
                  {t("By creating an account, you accept our")}{" "}
                  <Link href="/terms">{t("Terms")}</Link> {t("and")}{" "}
                  <Link href="/privacy">{t("Privacy Policy")}</Link>.
                </small>
              </>
            )}
            <button className={styles.submit} disabled={!configured}>
              {signup
                ? t("Create account")
                : recovery
                  ? t("Email reset link")
                  : t("Sign in")}
            </button>
          </form>
          <div className={styles.links}>
            <Link href={`${signup ? "/login" : "/signup"}?${nextParam}`}>
              {signup
                ? t("Already registered? Sign in")
                : t("Create an account")}
            </Link>
            {!signup && (
              <Link
                href={`/login?${recovery ? "" : "mode=reset&"}${nextParam}`}
              >
                {recovery ? t("Back to sign in") : t("Forgot password?")}
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

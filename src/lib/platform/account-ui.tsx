import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { authConfigured, PlatformError, requireUser } from "./server";
import "./account.css";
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
export function AccountNav() {
  return (
    <nav aria-label="Your account" className="member-nav">
      <Link href="/account">Profile</Link>
      <Link href="/usage">Credits &amp; usage</Link>
      <Link href="/billing">Billing</Link>
      <Link href="/account/settings">Settings</Link>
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
export function SetupNote() {
  return (
    <p className="member-note" role="status">
      WearIt accounts are awaiting setup. You can explore the seasonal edits
      while account access is being configured.
    </p>
  );
}
export function safeNext(input: unknown, fallback = "/account") {
  return typeof input === "string" && /^\/(?!\/)[\w/?=&%.-]*$/.test(input)
    ? input
    : fallback;
}
export function LoginForm({
  signup,
  query,
}: {
  signup: boolean;
  query: Record<string, string | string[] | undefined>;
}) {
  const next = safeNext(query.next);
  const business = /^\/brands(?:[/?]|$)/.test(next);
  const configured = authConfigured();
  const recovery = query.mode === "reset" && !signup;
  const action = signup ? "signup" : recovery ? "reset" : "login";
  const heading = signup
    ? business ? "Create your brand account" : "Create your account"
    : recovery
      ? "Reset your password"
      : business ? "Sign in to your brand workspace" : "Welcome back";
  return (
    <AccountShell label={business ? "WearIt for Brands" : "Your WearIt account"} title={heading}>
      <section className="member-panel">
        <p>
          {business && !recovery ? "Start with one garment photo. Save products, research ads and create a campaign for your brand." : signup
            ? "Keep your shopping finds, fitting-room previews, and occasion edits in one place."
            : recovery
              ? "Enter the email you use for WearIt to receive a password reset link."
              : "Sign in to open your fitting room, saved looks, and shopping history."}
        </p>
        {typeof query.notice === "string" && (
          <p className="member-note" role="status">
            {query.notice}
          </p>
        )}
        {!configured && (business ? <p className="member-note" role="status">Merchant accounts are awaiting configuration in this environment. <Link href="/brands/demo">Try the campaign editor and download a sample.</Link></p> : <SetupNote />)}
        <form className="member-form" action={`/auth/${action}`} method="post">
          <input type="hidden" name="next" value={next} />
          <label>
            Email address
            <input
              name="email"
              autoComplete="email"
              type="email"
              required
              maxLength={254}
            />
          </label>
          {!recovery && (
            <label>
              Password
              <input
                name="password"
                autoComplete={signup ? "new-password" : "current-password"}
                type="password"
                minLength={signup ? 10 : 1}
                required
                maxLength={128}
              />
            </label>
          )}
          {signup && (
            <>
              <label className="member-consent">
                <input type="checkbox" name="adult" value="yes" required /> I
                confirm I am 18 or older.
              </label>
              <small>
                By creating an account, you agree to our{" "}
                <Link href="/terms">Terms</Link> and acknowledge our{" "}
                <Link href="/privacy">Privacy Policy</Link>.
              </small>
            </>
          )}
          <button className="button" disabled={!configured}>
            {signup
              ? "Create account"
              : recovery
                ? "Email reset link"
                : "Sign in"}
          </button>
        </form>
        <div className="member-links">
          <Link
            href={`${signup ? "/login" : "/signup"}?next=${encodeURIComponent(next)}`}
          >
            {signup ? "Already registered? Sign in" : "Create an account"}
          </Link>
          {!signup && (
            <Link href={recovery ? "/login?next="+encodeURIComponent(next) : "/login?mode=reset&next="+encodeURIComponent(next)}>
              {recovery ? "Back to sign in" : "Forgot password?"}
            </Link>
          )}
        </div>
      </section>
    </AccountShell>
  );
}

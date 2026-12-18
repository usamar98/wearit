"use client";
import { useLocale } from "@/components/Locale";
import { LanguageSelect } from "@/components/Locale";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Bookmark, UserRound } from "lucide-react";

const studioPaths = new Set([
  "/",
  "/fr",
  "/de",
  "/es",
  "/it",
  "/brands/dashboard",
]);
export function SiteFooter({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return studioPaths.has(path) ? null : (
    <footer className="wb-foot wb-wrap">{children}</footer>
  );
}

export function OutfitNav() {
  const { t } = useLocale();
  const path = usePathname();
  const [signed, setSigned] = useState(false);
  useEffect(() => {
    if (studioPaths.has(path)) return;
    const ctrl = new AbortController();
    fetch("/api/auth/status", { cache: "no-store", signal: ctrl.signal })
      .then((r) => r.json())
      .then((s) => setSigned(Boolean(s.signedIn)))
      .catch(() => {});
    return () => ctrl.abort();
  }, [path]);
  if (studioPaths.has(path)) return null;
  const studio =
    path.startsWith("/brands/") ||
    path === "/login" ||
    path === "/signup" ||
    path.startsWith("/account");
  return (
    <header className="wb-head">
      <div className="wb-wrap">
        <Link href="/" aria-label={t("WearBrief home")} className="wordmark">
          Wear<i>Brief</i>.
        </Link>
        <nav aria-label={t("Main navigation")}>
          {studio ? (
            <Link href="/brands/dashboard">{t("Fashion studio")}</Link>
          ) : (
            <>
              <Link
                href="/create"
                aria-current={path === "/create" ? "page" : undefined}
              >
                {t("Create")}
              </Link>
              <Link
                href="/saved"
                aria-label={t("Saved looks")}
                aria-current={path === "/saved" ? "page" : undefined}
              >
                <Bookmark size={15} />
                <span className="wb-long">{t("Saved looks")}</span>
              </Link>
            </>
          )}
        </nav>
        <div className="wb-account">
          <LanguageSelect />
          <Link
            className="wb-long"
            href={studio ? "/brands/pricing" : "/pricing"}
          >
            {t("Pricing")}
          </Link>
          <Link
            className="wb-user"
            href={signed ? "/account" : "/login"}
            aria-label={signed ? t("Account") : t("Log in")}
          >
            <UserRound size={16} />
            <span className="wb-long">
              {signed ? t("Account") : t("Log in")}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}

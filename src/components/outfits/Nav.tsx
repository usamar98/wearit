"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Bookmark, UserRound } from "lucide-react";

const studioPaths = new Set(["/", "/brands/dashboard"]);
export function SiteFooter({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return studioPaths.has(path) ? null : (
    <footer className="wb-foot wb-wrap">{children}</footer>
  );
}

export function OutfitNav() {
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
        <Link href="/" aria-label="WearBrief home" className="wordmark">
          Wear<i>Brief</i>.
        </Link>
        <nav aria-label="Main navigation">
          {studio ? (
            <Link href="/brands/dashboard">Fashion studio</Link>
          ) : (
            <>
              <Link
                href="/create"
                aria-current={path === "/create" ? "page" : undefined}
              >
                Create
              </Link>
              <Link
                href="/saved"
                aria-current={path === "/saved" ? "page" : undefined}
              >
                <Bookmark size={15} />
                <span>
                  Saved<span className="wb-long"> looks</span>
                </span>
              </Link>
            </>
          )}
        </nav>
        <div className="wb-account">
          <Link
            className="wb-long"
            href={studio ? "/brands/pricing" : "/pricing"}
          >
            Pricing
          </Link>
          <Link
            className="wb-user"
            href={signed ? "/account" : "/login"}
            aria-label={signed ? "Account" : "Log in"}
          >
            <UserRound size={16} />
            <span className="wb-long">{signed ? "Account" : "Log in"}</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

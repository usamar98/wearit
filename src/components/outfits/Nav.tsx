"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Bookmark, UserRound } from "lucide-react";

export function OutfitNav() {
  const path = usePathname();
  const [signed, setSigned] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/auth/status", { cache: "no-store", signal: ctrl.signal })
      .then((r) => r.json())
      .then((s) => setSigned(Boolean(s.signedIn)))
      .catch(() => {});
    return () => ctrl.abort();
  }, [path]);
  return (
    <header className="wb-head">
      <div className="wb-wrap">
        <Link href="/" aria-label="WearBrief home" className="wordmark">
          Wear<i>Brief</i>.
        </Link>
        <nav aria-label="Main navigation">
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
        </nav>
        <div className="wb-account">
          <Link className="wb-long" href="/pricing">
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

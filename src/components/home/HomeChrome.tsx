"use client";

import Link, { type LinkProps } from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Suspense, useRef, useState, type ReactNode } from "react";
import { Measurement } from "@/components/seo/Measurement";
import { brand } from "@/lib/site";
import { safeNext } from "@/lib/platform/auth-navigation";
import styles from "./studio-home.module.css";
import navStyles from "./public-navigation.module.css";
import { SolutionsMenu } from "./SolutionsMenu";

function AccountLinks({ path, next }: { path: string; next?: string }) {
  const query = next ? "?next=" + encodeURIComponent(next) : "";
  return <>
    <Link href={`/login${query}`} className={navStyles.login} prefetch={false} aria-current={path === "/login" ? "page" : undefined}>
      Log in
    </Link>
    <Link href={`/signup${query}`} className={styles.brandsLink} prefetch={false} aria-current={path === "/signup" ? "page" : undefined}>
      Sign up
    </Link>
  </>;
}

function AuthPageLinks({ path }: { path: string }) {
  const params = useSearchParams();
  return <AccountLinks path={path} next={safeNext(params.get("next"))} />;
}

export function HomeHeader({ mark, path, links, signedIn, brandEntry }: {
  mark: ReactNode;
  path: string;
  links: readonly { href: string; label: string }[];
  signedIn: boolean;
  brandEntry: (href: string) => Pick<LinkProps, "prefetch" | "onNavigate">;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  const merchant = path.startsWith("/brands") || path === "/adradar";
  const destination = path === "/adradar" ? "/brands/intelligence/ads" : merchant ? "/brands/campaigns" : undefined;
  const close = () => {
    if (menu.current) menu.current.open = false;
  };
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className={`pill-header ${styles.masthead}`}>
        <div className={`pill-row ${styles.mastInner}`}>
          {mark}
          <nav aria-label="Main navigation" className={`${styles.desktopLinks} ${navStyles.destinations}`}>
            <SolutionsMenu path={path} brandEntry={brandEntry} />
            {links.map((link) => (
              <Link key={link.href} href={link.href} {...brandEntry(link.href)} aria-current={path === link.href ? "page" : undefined}>
                {link.label}
              </Link>
            ))}
          </nav>
          <div className={`${styles.mastActions} ${navStyles.accountActions}`}>
            {signedIn ? (
              <Link href="/account" className={styles.brandsLink} prefetch={false}>Account</Link>
            ) : path === "/login" || path === "/signup" ? (
              <Suspense fallback={<AccountLinks path={path} />}>
                <AuthPageLinks path={path} />
              </Suspense>
            ) : <AccountLinks path={path} next={destination} />}
            <details
              className={styles.menu}
              ref={menu}
              onToggle={(event) => setOpen(event.currentTarget.open)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  close();
                  menu.current?.querySelector("summary")?.focus();
                }
              }}
            >
              <summary aria-label={open ? "Close menu" : "Open menu"}>
                {open ? <X size={22} /> : <Menu size={22} />}
              </summary>
              <nav aria-label="More navigation" className="pill-menu">
                <SolutionsMenu path={path} brandEntry={brandEntry} onFollow={close} />
                {links.map((link) => (
                  <Link
                    href={link.href}
                    key={link.href}
                    {...brandEntry(link.href)}
                    aria-current={path === link.href ? "page" : undefined}
                    onClick={close}
                  >
                    {link.label}
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                ))}
              </nav>
            </details>
          </div>
        </div>
      </header>
    </>
  );
}

export function HomeFooter({ mark }: { mark: ReactNode }) {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerTop}>
        {mark}
        <nav aria-label="Footer navigation">
          <Link href="/brands/dashboard?new=1" prefetch={false}>Create campaign</Link>
          <Link href="/personal">Personal Studio</Link>
          <Link href="/brands/pricing">Pricing</Link>
          <Link href="/about">About</Link>
          <Link href="/contact">Contact</Link>
        </nav>
      </div>
      <div className={styles.footerBase}>
        <small>© {new Date().getFullYear()} {brand}</small>
        <nav aria-label="Policies">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/refunds">Refunds</Link>
          <Measurement />
        </nav>
      </div>
    </footer>
  );
}

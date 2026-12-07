"use client";

import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Measurement } from "@/components/seo/Measurement";
import styles from "./studio-home.module.css";

const links = [
  { label: "The studio", href: "#studio" },
  { label: "AdRadar", href: "#adradar" },
  { label: "Showcase", href: "#showcase" },
  { label: "Pricing", href: "/brands/pricing" },
];

export function HomeHeader({ mark }: { mark: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => {
    if (menu.current) menu.current.open = false;
  };
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className={styles.masthead}>
        <div className={styles.mastInner}>
          {mark}
          <nav aria-label="Main navigation" className={styles.desktopLinks}>
            {links.map((link) => (
              <Link key={link.href} href={link.href} prefetch={false}>
                {link.label}
              </Link>
            ))}
          </nav>
          <div className={styles.mastActions}>
            <a href="#personal" className={styles.personalLink}>
              Personal WearIt
            </a>
            <Link className={styles.brandsLink} href="/brands" prefetch={false}>
              For Brands <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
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
              <nav aria-label="More navigation">
                {[
                  ...links,
                  { label: "Personal WearIt", href: "#personal" },
                  { label: "Sample campaign", href: "/brands/demo" },
                ].map((link) => (
                  <Link
                    href={link.href}
                    key={link.href}
                    prefetch={false}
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
          <Link href="/brands">For Brands</Link>
          <Link href="/brands/pricing">Business pricing</Link>
          <a href="#personal">Personal WearIt</a>
          <Link href="/about">About</Link>
          <Link href="/contact">Contact</Link>
        </nav>
      </div>
      <div className={styles.footerBase}>
        <small>© {new Date().getFullYear()} WearIt</small>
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

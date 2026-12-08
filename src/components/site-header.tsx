"use client";

import Link, { type LinkProps } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bookmark,
  Camera,
  Compass,
  Menu,
  Search,
  ShoppingBag,
  Snowflake,
  UserRound,
  WandSparkles,
  X,
} from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { HomeHeader, HomeFooter } from "@/components/home/HomeChrome";
import { Measurement } from "@/components/seo/Measurement";
import type { Campaign } from "@/lib/campaigns";
import { publicNavigation } from "@/lib/public-navigation";
import { workspaceDestination } from "@/lib/brands/workspace-pages";
import { brand } from "@/lib/site";
import navStyles from "./home/public-navigation.module.css";

const nav = [
  { href: "/discover", label: "Discover" },
  { href: "/try-on", label: "Virtual Try-On" },
  { href: "/builder", label: "Find an Outfit" },
  { href: "/stylist", label: "AI Stylist" },
  { href: "/brands", label: "For Brands" },
  { href: "/brands/pricing", label: "Pricing" },
];
const mobile = [
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/search", label: "Search", icon: Search },
  { href: "/try-on", label: "Try On", icon: Camera },
  { href: "/saved", label: "Saved", icon: Bookmark },
  { href: "/account", label: "Profile", icon: UserRound },
];
const businessMobile = [
  { href: "/brands", label: "Brands", icon: Compass }, { href: "/brands/intelligence/ads", label: "AdRadar", icon: Search },
  { href: "/brands/campaigns", label: "Create", icon: WandSparkles }, { href: "/brands/pricing", label: "Pricing", icon: ShoppingBag },
  { href: "/brands/dashboard", label: "Workspace", icon: UserRound },
];

function useSignedIn(path: string) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    let pending: AbortController | undefined;
    async function refresh() {
      pending?.abort();
      const request = new AbortController();
      pending = request;
      try {
        const response = await fetch("/api/auth/status", {
          credentials: "same-origin",
          cache: "no-store",
          signal: request.signal,
        });
        const status = response.ok ? await response.json() : null;
        if (!request.signal.aborted) setSignedIn(typeof status?.signedIn === "boolean" ? status.signedIn : null);
      } catch {
        if (!request.signal.aborted) setSignedIn(null);
      }
    }
    function onShow(event: PageTransitionEvent) {
      if (event.persisted) void refresh();
    }
    function onVisibilityChange() {
      if (document.visibilityState === "visible") void refresh();
    }
    void refresh();
    window.addEventListener("pageshow", onShow);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      pending?.abort();
      window.removeEventListener("pageshow", onShow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [path]);
  return signedIn;
}

export function Wordmark() {
  return (
    <Link
      prefetch={false}
      href="/"
      aria-label={`${brand} home`}
      className="wordmark"
    >
      Wear<i>Brief</i>
      <span>.</span>
    </Link>
  );
}
type SiteHeaderProps = {
  campaign: Campaign;
  demo: boolean;
};
export function SiteHeader(props: SiteHeaderProps) {
  const path = usePathname();
  if (workspaceDestination(path)) return null;
  return <PublicSiteHeader {...props} path={path} />;
}
function PublicSiteHeader({ campaign, demo, path }: SiteHeaderProps & { path: string }) {
  const router = useRouter();
  const [opening, startOpening] = useTransition();
  const signedIn = useSignedIn(path);
  const brandsHref = signedIn ? "/brands/dashboard" : "/brands";
  const business = path === "/brands" || path.startsWith("/brands/");
  const publicHeader = path === "/" || path === "/login" || path === "/signup" || publicNavigation.some(link => link.href === path);
  const links = (publicHeader || business ? publicNavigation : nav).map(link =>
    link.href === "/brands" ? { ...link, href: brandsHref } : link
  );
  const [expanded, setExpanded] = useState(false);
  function brandEntry(href: string): Pick<LinkProps, "prefetch" | "onNavigate"> {
    if (href !== "/brands" && href !== "/brands/dashboard") return { prefetch: false };
    return {
      prefetch: href === "/brands" && signedIn === false,
      onNavigate(event) {
        event.preventDefault();
        startOpening(() => router.push(href));
      },
    };
  }
  const progress = opening && <div role="status" className={navStyles.opening}>
    {signedIn ? "Opening brand workspace…" : "Opening WearBrief for Brands…"}
  </div>;
  if (publicHeader)
    return <><HomeHeader key={path} mark={<Wordmark />} path={path} links={links} signedIn={signedIn === true} brandEntry={brandEntry} />{progress}</>;
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {business ? <div className="announcement"><Link href="/brands/demo">Explore the sample fashion campaign</Link><span className="announcement-divider" /><Link href="/brands/pricing">Business packages</Link></div> : <div className="announcement">
        {"announcementIcon" in campaign && campaign.announcementIcon === "snowflake" && (
          <Snowflake size={13} aria-hidden="true" />
        )}
        <Link prefetch={false} href={campaign.href}>
          {campaign.title} <span>{campaign.detail}</span>
        </Link>
        <span className="announcement-divider" />
        <Link prefetch={false} href={demo ? "/demo" : campaign.secondaryHref}>
          {demo ? "Explore the fitting demo" : campaign.secondary}
        </Link>
      </div>}
      <header className="pill-header masthead">
        <div className="pill-row">
          <Wordmark />
          <nav className="desktop-nav" aria-label="Main navigation">
            {links.map((n) => (
              <Link
                {...brandEntry(n.href)}
                key={n.href}
                href={n.href}
                aria-current={path === n.href ? "page" : undefined}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="header-actions">
            {!business && !expanded && <Link className="mobile-for-brands" href={brandsHref} {...brandEntry(brandsHref)}>For Brands</Link>}
            <Link
              prefetch={false}
              href={business ? "/brands/intelligence/saved" : "/saved"}
              aria-label={business ? "Saved ad references" : "Saved Looks"}
              title={business ? "Saved ad references" : "Saved Looks"}
              className="saved-link"
            >
              <Bookmark size={19} />
            </Link>
            <Link {...brandEntry(business ? "/brands/dashboard" : "/account")} href={business ? "/brands/dashboard" : "/account"} className="account-link" aria-label={business ? "Workspace" : "Account"}>
              <UserRound size={16} />
              <span>{business ? "Workspace" : "Account"}</span>
            </Link>
            <button
              className="menu-toggle"
              aria-label={expanded ? "Close menu" : "Open menu"}
              aria-controls="mobile-menu"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {expanded && (
          <nav
            id="mobile-menu"
            className="pill-menu mobile-menu"
            aria-label="More navigation"
          >
            {[
              ...links,
              ...(business ? [{href:"/brands/dashboard",label:"Workspace"}] : [
              { href: "/closet", label: "My closet" },
              { href: "/saved", label: "Saved Looks" },
              { href: "/account", label: "Account" },
              ]),
            ].map((n) => (
              <Link
                {...brandEntry(n.href)}
                href={n.href}
                key={n.label}
                onClick={() => setExpanded(false)}
              >
                {n.label}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <nav className="bottom-nav" aria-label="Mobile navigation">
        {(business ? businessMobile : mobile).map(({ href, label, icon: Icon }) => (
          <Link
            {...brandEntry(href === "/brands" ? brandsHref : href)}
            href={href === "/brands" ? brandsHref : href}
            aria-current={path === href ? "page" : undefined}
            key={href}
          >
            <Icon size={19} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      {progress}
    </>
  );
}
export function SiteFooter() {
  const path = usePathname();
  if (path === "/") return <HomeFooter mark={<Wordmark />} />;
  if (workspaceDestination(path)) return (
    <footer className="studio-footer" aria-label="Studio support and privacy">
      <Link href="/contact" prefetch={false}>Support</Link>
      <Link href="/privacy" prefetch={false}>Privacy</Link>
      <Link href="/terms" prefetch={false}>Terms</Link>
      <Measurement />
    </footer>
  );
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-upper">
          <div>
            <Wordmark />
            <p>{path.startsWith("/brands") || path === "/adradar"
              ? "Create fashion photography, ads and videos from your garment photos."
              : "Plan outfits, try on clothes and shop the pieces you need."}</p>
          </div>
          <div>
            <strong>Explore</strong>
            <Link prefetch={false} href="/brands/fashion-campaign-generator">
              Campaign Builder for brands
            </Link>
            <Link prefetch={false} href="/tools">
              Shopping tools
            </Link>
            <Link prefetch={false} href="/occasions">
              Occasion outfits
            </Link>
            <Link prefetch={false} href="/styles">
              Style library
            </Link>
            <Link prefetch={false} href="/outfits">
              Outfits by budget
            </Link>
            <Link prefetch={false} href="/guides">
              Fashion guides
            </Link>
            <Link prefetch={false} href="/discover">
              <ShoppingBag size={15} />
              Discover
            </Link>
            <Link prefetch={false} href="/try-on">
              <Camera size={15} />
              Virtual Try-On
            </Link>
            <Link prefetch={false} href="/stylist">
              <WandSparkles size={15} />
              AI Stylist
            </Link>
          </div>
          <div>
            <strong>{brand}</strong>
            <Link prefetch={false} href="/closet">
              My closet
            </Link>
            <Link prefetch={false} href="/about">
              About {brand}
            </Link>
            <Link prefetch={false} href="/methodology">
              How matching works
            </Link>
            <Link prefetch={false} href="/contact">
              Contact
            </Link>
            <Link prefetch={false} href="/brands/pricing">
              Pricing
            </Link>
            <Link prefetch={false} href="/account">
              Account
            </Link>
            <Link prefetch={false} href="/usage">
              Credits & usage
            </Link>
          </div>
          <div>
            <strong>Policies</strong>
            <Link prefetch={false} href="/privacy">
              Privacy
            </Link>
            <Link prefetch={false} href="/terms">
              Terms
            </Link>
            <Link prefetch={false} href="/refunds">
              Refunds
            </Link>
            <Measurement />
          </div>
        </div>
        <div className="footer-base">© {new Date().getFullYear()} {brand}</div>
      </div>
    </footer>
  );
}

import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, Bookmark, ScanFace, Shirt } from "lucide-react";
import {
  AccountShell,
  AccountNav,
  PrivateMetadata,
  SetupNote,
  pageUser,
} from "@/lib/platform/account-ui";
import { isAdmin, userDb } from "@/lib/platform/server";
import WorkspaceNavLink from "@/components/brands/WorkspaceNavLink";
import styles from "./account-home.module.css";

const wardrobeTools = [
  { href: "/try-on", label: "Virtual fitting room", description: "Try a garment on your photo.", icon: ScanFace },
  { href: "/closet", label: "Personal closet", description: "Organize the clothes you already own.", icon: Shirt },
  { href: "/saved", label: "Saved looks", description: "Revisit your outfits and fitting-room previews.", icon: Bookmark },
];

export const metadata = { ...PrivateMetadata, title: "Your account" };
export const dynamic = "force-dynamic";
export default async function Account() {
  const user = await pageUser("/account");
  if (!user)
    return (
      <AccountShell label="Your WearBrief account" title="Your profile">
        <SetupNote />
        <Link className="button secondary" href="/discover">
          Explore Discover
        </Link>
      </AccountShell>
    );
  const { data } = await (await userDb())
    .from("profiles")
    .select("display_name")
    .eq("user_id", user.id)
    .single();
  return (
    <AccountShell
      label="Your WearBrief account"
      title={data?.display_name || "Your profile"}
    >
      <AccountNav />
      <nav className={styles.shortcuts} aria-label="Workspaces and wardrobe">
        <WorkspaceNavLink href="/brands/dashboard" className={styles.business}>
          <div className={styles.businessCopy}>
            <span className={styles.businessTitle}>Brand workspace</span>
            <span>Turn a product photo into ads, carousels and films.</span>
            <span className={styles.dashboardAction}>Open dashboard <ArrowUpRight size={17} aria-hidden="true" /></span>
          </div>
          <div className={styles.photo}>
            <Image src="/home-studio/ivory-blazer-model.webp" alt="" fill sizes="(max-width: 720px) 32vw, 165px" />
          </div>
        </WorkspaceNavLink>
        <div className={styles.personal}>
          {wardrobeTools.map(({ href, label, description, icon: Icon }) => (
            <Link key={href} href={href} className={styles.shortcut}>
              <Icon size={20} strokeWidth={1.5} aria-hidden="true" />
              <span><strong>{label}</strong><small>{description}</small></span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </nav>
      <section className="member-panel">
        <h2>Personal details</h2>
        <p>{user.email}</p>
        <div className={styles.actions}>
          <Link href="/account/settings" className="button secondary">Edit profile</Link>
          {isAdmin(user) && <Link className="button secondary" href="/admin">Open administration</Link>}
        </div>
      </section>
      <form action="/auth/logout" method="post">
        <button className="button secondary">Sign out</button>
      </form>
    </AccountShell>
  );
}

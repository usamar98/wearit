"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import { assetUrl, type Kit } from "@/lib/brands/content";
import styles from "./identity-preview.module.css";

export default function BrandIdentityPreview({ workspace, kit, children }: {
  workspace: string; kit: Kit; children: ReactNode;
}) {
  const [draft, setDraft] = useState(kit);
  const family = draft.font === "Instrument Serif" ? "var(--wearit-serif), Georgia, serif"
    : draft.font === "DM Sans" ? "var(--wearit-sans), Arial, sans-serif" : draft.font;
  return <div className={styles.layout}>
    <div onChange={event => {
      const control = event.target;
      if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement) {
        const { name, value } = control;
        if (["name", "positioning", "cta", "logo_id", "primary", "secondary", "font"].includes(name)) {
          setDraft(previous => ({ ...previous, [name]: value }));
        }
      }
    }}>{children}</div>
    <aside className={styles.panel} aria-label="Brand identity preview">
      <h2>Identity preview</h2>
      <div className={styles.art} style={{ backgroundColor: draft.primary, color: draft.secondary }}>
        <div className={styles.mark}>{draft.logo_id
          ? <Image unoptimized src={assetUrl(workspace, draft.logo_id)} width={100} height={44} alt={draft.name + " logo"} />
          : draft.name}</div>
        <strong style={{ fontFamily: family }}>{draft.positioning || draft.name}</strong>
        {draft.cta && <span className={styles.cta} style={{ backgroundColor: draft.secondary, color: draft.primary }}>{draft.cta}</span>}
      </div>
      <dl className={styles.specs}>{[["Background", draft.primary], ["Text", draft.secondary], ["Typeface", draft.font]].map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      )}</dl>
    </aside>
  </div>;
}

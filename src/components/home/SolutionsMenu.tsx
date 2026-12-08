"use client";

import Link, { type LinkProps } from "next/link";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { solutions } from "@/lib/public-navigation";
import styles from "./public-navigation.module.css";

type Props = {
  path: string;
  brandEntry: (href: string) => Pick<LinkProps, "prefetch" | "onNavigate">;
  onFollow?: () => void;
};

export function SolutionsMenu({ path, brandEntry, onFollow }: Props) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const element = disclosure.current;
    function dismiss(event: PointerEvent) {
      if (element && event.target instanceof Node && !element.contains(event.target)) element.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  return (
    <details ref={disclosure} className={styles.solutions}
      onToggle={event => setOpen(event.currentTarget.open)}
      onBlur={event => {
        if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={event => {
        if (event.key !== "Escape" || !event.currentTarget.open) return;
        event.stopPropagation();
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }}>
      <summary>Solutions <ChevronDown size={15} aria-hidden="true" /></summary>
      <ul className={styles.solutionLinks}>
        {solutions.map(({ href, label }) => (
          <li key={href}><Link href={href} {...brandEntry(href)} aria-current={path === href.split("?")[0] ? "page" : undefined}
            onClick={() => {
              if (disclosure.current) disclosure.current.open = false;
              onFollow?.();
            }}>{label}</Link></li>
        ))}
      </ul>
    </details>
  );
}

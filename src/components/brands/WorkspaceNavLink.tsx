"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { useWorkspaceTransition } from "./WorkspaceTransition";
import { workspaceDestination } from "@/lib/brands/workspace-pages";
import styles from "./workspace-nav-link.module.css";

function NavigationProgress() {
  const { pending } = useLinkStatus();
  return pending ? <span role="status" className={styles.progress} aria-label="Opening page" /> : null;
}

type Props = Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string; onFollow?: () => void };

export default function WorkspaceNavLink({ children, href, onFollow, ...props }: Props) {
  const transition = useWorkspaceTransition();
  const pathname = href.split(/[?#]/, 1)[0];
  const inWorkspace = transition && (pathname === "/account" || workspaceDestination(pathname));
  function warmEditor() {
    if (/^\/brands\/studio\/(image-ads|carousel-ads)(?:[?#]|$)/.test(href)) {
      // Download the renderer on intent without prefetching a merchant's draft or approval state.
      void import("konva").catch(() => {});
    }
  }
  return <Link {...props} href={href}
    onPointerEnter={event => { props.onPointerEnter?.(event); if (event.pointerType !== "touch") warmEditor(); }}
    onFocus={event => { props.onFocus?.(event); warmEditor(); }}
    onTouchStart={event => { props.onTouchStart?.(event); warmEditor(); }}
    onNavigate={event => {
      onFollow?.();
      if (inWorkspace) {
        event.preventDefault();
        transition.navigate(href, { scroll: props.scroll, replace: props.replace });
      }
    }}>{children}{!inWorkspace && <NavigationProgress />}</Link>;
}

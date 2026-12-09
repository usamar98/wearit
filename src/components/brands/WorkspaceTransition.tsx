"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useOptimistic, useRef, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { workspaceDestination } from "@/lib/brands/workspace-pages";
import styles from "./workspace.module.css";

type Destination = NonNullable<ReturnType<typeof workspaceDestination>> & { href: string; scroll: boolean };
type Options = { scroll?: boolean; replace?: boolean };
type Navigation = {
  pending: Destination | null;
  navigate: (href: string, options?: Options) => void;
  currentIntent: () => number;
};
const NavigationContext = createContext<Navigation | null>(null);

export function WorkspaceTransition({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [pending, indicate] = useOptimistic<Destination | null>(null);
  const intent = useRef(0);
  const currentIntent = useCallback(() => intent.current, []);
  useEffect(() => {
    const onHistory = () => { intent.current += 1; };
    window.addEventListener("popstate", onHistory);
    return () => window.removeEventListener("popstate", onHistory);
  }, []);
  const navigate = useCallback((href: string, options: Options = {}) => {
    intent.current += 1;
    const target = new URL(href, window.location.href);
    const page = workspaceDestination(target.pathname, target.searchParams) ?? (target.pathname === "/account"
      ? { view: "account", title: "Personal account", section: "Account" } : null);
    const samePage = target.pathname === window.location.pathname && target.search === window.location.search;
    startTransition(() => {
      indicate(page && !samePage ? { ...page, href, scroll: options.scroll !== false } : null);
      if (options.replace) router.replace(href, { scroll: options.scroll });
      else router.push(href, { scroll: options.scroll });
    });
  }, [indicate, router]);
  const value = useMemo(() => ({ pending, navigate, currentIntent }), [pending, navigate, currentIntent]);
  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}

export function useWorkspaceTransition() {
  return useContext(NavigationContext);
}

// Mutations can finish after the user has already left the form that submitted them.
export function useWorkspaceRouter() {
  const router = useRouter();
  const transition = useWorkspaceTransition();
  const navigate = transition?.navigate;
  const currentIntent = transition?.currentIntent;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const push = useCallback((href: string, options?: { scroll?: boolean }) => {
    if (mounted.current) (navigate ?? router.push)(href, options);
  }, [navigate, router]);
  const afterSave = useCallback(() => {
    const startedAt = currentIntent?.();
    return (href: string, options?: { scroll?: boolean }) => {
      if (currentIntent?.() === startedAt) push(href, options);
    };
  }, [currentIntent, push]);
  return { push, afterSave };
}

export function WorkspacePanel({ children, className }: { children: ReactNode; className?: string }) {
  const pending = useWorkspaceTransition()?.pending;
  const header = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (!pending?.scroll || !header.current) return;
    const { top, bottom } = header.current.getBoundingClientRect();
    if (bottom < 0 || top >= window.innerHeight) header.current.scrollIntoView({ block: "start", behavior: "instant" });
  }, [pending]);
  return <>
    <div hidden={Boolean(pending)} className={className}>{children}</div>
    {pending && <div className={className ?? ("brand-work " + styles.content)}>
      <header className={styles.pageHeader}>
        <div><p className={styles.breadcrumb}>{pending.section}</p><h1 ref={header}>{pending.title}</h1></div>
      </header>
      <div role="status" aria-label={"Opening " + pending.title} className={styles.opening}>
        <span className={styles.loadingLine} aria-hidden="true" />
        <span>Opening {pending.title}…</span>
      </div>
      <div aria-hidden="true" className={styles.skeleton}>
        <div /><div /><div />
      </div>
    </div>}
  </>;
}

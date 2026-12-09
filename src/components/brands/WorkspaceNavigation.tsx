"use client";

import {
  Aperture, ArrowUpRight, Bookmark, Clapperboard, CreditCard, FolderOpen,
  GalleryHorizontalEnd, Image as ImageIcon, Layers, LayoutDashboard, Menu,
  Mic, NotebookPen, PanelsTopLeft, Plus, Radar, Scan, Search, Settings, Video,
  Shirt, SwatchBook, Telescope, TrendingUp, UserRound, X, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { studioSections, workspaceSectionFor, workspaceSectionHref, type WorkspaceNavContext, type WorkspacePath } from "@/lib/brands/workspace-sections";
import { advancedTools, type AdvancedTool } from "@/lib/brands/advanced-tools";
import WorkspaceNavLink from "./WorkspaceNavLink";
import { useWorkspaceTransition } from "./WorkspaceTransition";
import styles from "./workspace-navigation.module.css";

const icons: Record<WorkspacePath, LucideIcon> = {
  "product-to-ads": Layers, "ugc-studio": Video,
  dashboard: LayoutDashboard, campaigns: PanelsTopLeft, products: Shirt, assets: FolderOpen,
  "brand-kit": SwatchBook, "studio/photography": Aperture, "studio/image-ads": ImageIcon,
  "studio/carousel-ads": GalleryHorizontalEnd, "studio/video-ads": Clapperboard,
  "studio/talking-ads": Mic, "studio/brand-models": UserRound, "studio/outfit-photos": Layers,
  "studio/media-tools": Scan, "intelligence/ads": Radar, "intelligence/competitors": Telescope,
  "intelligence/demand": TrendingUp, "campaigns/planner": NotebookPen, "intelligence/saved": Bookmark,
  billing: CreditCard, settings: Settings,
};

type Tool = { path: WorkspacePath; label: string; keywords: string; tool?: AdvancedTool["key"]; format?: string };

const aliases: Partial<Record<WorkspacePath, string>> = {
  dashboard: "overview recent campaigns",
  campaigns: "campaign builder drafts downloads",
  "campaigns/planner": "campaign planner plans briefs",
  products: "catalog catalogue garment library",
  "studio/image-ads": "single image static ad designer",
  "studio/carousel-ads": "carousel cards slides",
  "studio/video-ads": "runway walk editorial modeling spoken product introduction",
  "studio/media-tools": "media editing tools",
};
const tools: Tool[] = [
  ...studioSections.flatMap(section => section.pages.map(([path, label]) => {
    const action = advancedTools.find(tool => tool.path === path && path !== "studio/media-tools");
    return { path, label, keywords: [section.label, aliases[path], path, action?.action, action?.label].filter(Boolean).join(" ") };
  })),
  ...advancedTools.filter(entry => entry.path === "studio/media-tools").map(entry => ({
    path: entry.path, label: entry.label, keywords: entry.action + " Media tools", tool: entry.key,
  })),
  { path: "studio/video-ads", label: "Custom ad from a prompt", keywords: "MiniMax video 5–30 seconds", format: "minimax" },
  { path: "studio/video-ads", label: "Quick motion clip", keywords: "Kling five second video", format: "clip" },
  { path: "product-to-ads", label: "Product to Ads", keywords: "import product URL upload photo create campaign" },
  { path: "ugc-studio", label: "Creator Try-On", keywords: "AI UGC Studio creator try on video" },
];

export default function WorkspaceNavigation({ workspace, name, view, canCreate, creating, creatingFormat, context }: {
  workspace: string; name: string; view: string; canCreate: boolean; creating: boolean; creatingFormat?: string; context: WorkspaceNavContext;
}) {
  const transition = useWorkspaceTransition();
  const currentView = transition?.pending?.view ?? view;
  const onCreate = transition?.pending ? transition.pending.view === "dashboard" &&
    new URLSearchParams(transition.pending.href.split("?")[1]).get("new") === "1" : creating;
  const format = transition?.pending ? new URLSearchParams(transition.pending.href.split("?")[1]).get("format") : creatingFormat;
  const selected = workspaceSectionFor(onCreate ? (format === "creator" || format === "talking-creator" ? "ugc-studio" : "product-to-ads") : currentView);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const terms = query.toLowerCase().trim().split(/\s+/);
  const results = tools.filter(({ label, keywords, path }) =>
    (canCreate || (path !== "product-to-ads" && path !== "ugc-studio")) &&
    terms.every(term => (label + " " + keywords).toLowerCase().includes(term)));

  function showSearch() {
    if (!dialog.current) return;
    setSearchOpen(true);
    if (!dialog.current.open) dialog.current.showModal();
    input.current?.focus();
    input.current?.select();
  }

  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
          !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      showSearch();
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  function closeMenu() {
    setOpen(false);
  }

  function searchKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    const target = event.target;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.close();
      return;
    }
    if (event.key === "Enter" && target === input.current && query.trim()) {
      const first = event.currentTarget.querySelector<HTMLAnchorElement>("[data-result]");
      if (first) { event.preventDefault(); first.click(); }
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>("[data-result]"));
    const index = target instanceof HTMLAnchorElement ? links.indexOf(target) : -1;
    if (index < 0 && target !== input.current) return;
    event.preventDefault();
    if (event.key === "ArrowUp" && index <= 0) input.current?.focus();
    else links[Math.min(links.length - 1, index + (event.key === "ArrowDown" ? 1 : -1))]?.focus();
  }

  return (
    <aside className={styles.rail} data-open={open} data-create={canCreate} aria-label="Studio tools"
      onKeyDown={event => {
        if (event.key === "Escape" && !dialog.current?.open && open && menuButton.current?.offsetWidth) {
          closeMenu();
          menuButton.current.focus();
        }
      }}>
      <div className={styles.masthead}>
        <div className={styles.identity}>
          <Link href="/" prefetch={false} className={styles.wordmark} aria-label="WearBrief home">
            <span>WearBrief.</span><span>Studio</span>
          </Link>
          <span className={styles.mobileName}>{name}</span>
        </div>
        <button type="button" aria-label="Search workspace tools" title="Find a tool (Ctrl/⌘ K)"
          aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k"
          className={styles.iconButton} onClick={showSearch}><Search size={17} aria-hidden="true" /></button>
        <button type="button" className={styles.menuButton} ref={menuButton} aria-label="Workspace menu"
          aria-controls="workspace-menu-panel" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
        </button>
      </div>
      {canCreate && <WorkspaceNavLink className={styles.create} href={"/brands/dashboard?" + new URLSearchParams({ workspace, new: "1" })}
        onFollow={closeMenu}><Plus size={17} strokeWidth={1.8} aria-hidden="true" /><span>Create campaign</span></WorkspaceNavLink>}
      <div id="workspace-menu-panel" className={styles.panel}>
        <nav aria-label="Business workspace" className={styles.links}>
          {studioSections.map(section => {
            const Icon = section.path === "products" ? FolderOpen : icons[section.path];
            const isCurrent = selected?.path === section.path;
            const path = !canCreate && section.path === "ugc-studio" ? "studio/talking-ads"
              : !canCreate && section.path === "product-to-ads" ? "products" : section.path;
            return <WorkspaceNavLink key={section.path} className={styles.navItem}
              href={workspaceSectionHref(path, workspace, path === "dashboard" ? {} : context)} onFollow={closeMenu}
              aria-current={isCurrent ? (onCreate || currentView === section.path ? "page" : "location") : undefined}>
              <Icon aria-hidden="true" size={18} strokeWidth={1.7} /><span>{section.label}</span>
            </WorkspaceNavLink>;
          })}
        </nav>
        <div className={styles.footer}>
          <WorkspaceNavLink href="/account" className={styles.account} aria-label="Personal account" onFollow={closeMenu}>
            <span className={styles.avatar} aria-hidden="true">{name.trim().slice(0, 1).toUpperCase() || "W"}</span>
            <span className={styles.accountName}><strong>{name}</strong><span>Personal account</span></span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </WorkspaceNavLink>
        </div>
      </div>
      <dialog className={styles.dialog} ref={dialog} aria-labelledby="workspace-search-title"
        onClose={() => { setSearchOpen(false); setQuery(""); }} onKeyDown={searchKeyDown}>
        <div className={styles.dialogHeader}>
          <h2 id="workspace-search-title">Find a workspace tool</h2>
          <button type="button" className={styles.iconButton} aria-label="Close tool search"
            onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button>
        </div>
        <label className={styles.search}>
          <Search size={17} aria-hidden="true" />
          <input ref={input} type="search" value={query} placeholder="Search tools" aria-label="Find a workspace tool"
            onChange={event => setQuery(event.target.value)} />
        </label>
        <div className={styles.results}>
          {searchOpen && results.map(result => {
            const Icon = icons[result.path];
            let href = workspaceSectionHref(result.path, workspace, context, result.tool);
            if (result.format) href += "&format=" + result.format;
            return <WorkspaceNavLink className={styles.navItem} key={result.tool ?? result.format ?? result.path} data-result
              href={href} onFollow={() => { dialog.current?.close(); closeMenu(); }}>
              <Icon size={16} aria-hidden="true" /><span>{result.label}</span>
            </WorkspaceNavLink>;
          })}
          {!results.length && <p className={styles.noTools} role="status">No matching tools.</p>}
        </div>
      </dialog>
    </aside>
  );
}

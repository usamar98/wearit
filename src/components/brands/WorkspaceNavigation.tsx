"use client";

import {
  Aperture, ArrowUpRight, Bookmark, ChevronDown, Clapperboard, CreditCard,
  FolderOpen, GalleryHorizontalEnd, Image as ImageIcon, LayoutDashboard, Menu,
  Layers, Mic, NotebookPen, PanelsTopLeft, Radar, Scan, Search, Settings, Shirt, SwatchBook, Telescope, TrendingUp, UserRound, X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { workspaceSections, type WorkspacePath } from "@/lib/brands/workspace-pages";
import { advancedTools, type AdvancedTool } from "@/lib/brands/advanced-tools";
import WorkspaceNavLink from "./WorkspaceNavLink";
import { useWorkspaceTransition } from "./WorkspaceTransition";
import styles from "./workspace-navigation.module.css";

const icons: Record<WorkspacePath, LucideIcon> = {
  dashboard: LayoutDashboard, campaigns: PanelsTopLeft, products: Shirt, assets: FolderOpen,
  "brand-kit": SwatchBook, "studio/photography": Aperture, "studio/image-ads": ImageIcon,
  "studio/carousel-ads": GalleryHorizontalEnd, "studio/video-ads": Clapperboard,
  "studio/talking-ads": Mic, "studio/brand-models": UserRound,
  "studio/outfit-photos": Layers, "studio/media-tools": Scan,
  "intelligence/ads": Radar, "intelligence/competitors": Telescope, "intelligence/demand": TrendingUp, "campaigns/planner": NotebookPen,
  "intelligence/saved": Bookmark, billing: CreditCard, settings: Settings,
};

const sectionOrder: Record<(typeof workspaceSections)[number]["title"], number> = {
  Workspace: 0, "Creative studio": 1, Campaigns: 2, Discover: 3, "Brand and assets": 4, Account: 5,
};
const navigationSections = [...workspaceSections].sort((a, b) => sectionOrder[a.title] - sectionOrder[b.title]);

type ToolLink = { path: WorkspacePath; label: string; tool?: AdvancedTool["key"] };

const menuChange = "wearbrief:studio-menu";
const temporaryFolds = new Map<string, string>();

function subscribeToFolds(notify: () => void) {
  window.addEventListener(menuChange, notify);
  return () => window.removeEventListener(menuChange, notify);
}

function readFolds(key: string) {
  try { return sessionStorage.getItem(key) ?? temporaryFolds.get(key) ?? ""; }
  catch { return temporaryFolds.get(key) ?? ""; }
}

export default function WorkspaceNavigation({ workspace, name, view }: {
  workspace: string; name: string; view: string;
}) {
  const currentView = useWorkspaceTransition()?.pending?.view ?? view;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const foldKey = "wearbrief:studio-menu:" + workspace;
  const savedFolds = useSyncExternalStore(subscribeToFolds, () => readFolds(foldKey), () => "");
  const collapsed = savedFolds ? savedFolds.split("|") : [];
  const input = useRef<HTMLInputElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const word = query.trim().toLowerCase();
  const matchesTool = workspaceSections.some(section => section.pages.some(([, label]) => label.toLowerCase().includes(word)));
  const actions = matchesTool ? [] : advancedTools.filter(tool => tool.action.toLowerCase().includes(word) || tool.label.toLowerCase().includes(word));
  const groups = navigationSections.map(section => ({
    ...section,
    pages: section.pages.flatMap(([path, label]): ToolLink[] => {
      if (matchesTool) return label.toLowerCase().includes(word) ? [{ path, label }] : [];
      if (actions.length) return actions.filter(action => action.path === path)
        .map(action => ({ path, label: action.label, tool: action.key }));
      return section.title.toLowerCase().includes(word) ? [{ path, label }] : [];
    }),
  })).filter(section => section.pages.length);

  function toggleGroup(title: string) {
    const next = collapsed.includes(title) ? collapsed.filter(group => group !== title) : [...collapsed, title];
    const value = next.join("|");
    temporaryFolds.set(foldKey, value);
    try { sessionStorage.setItem(foldKey, value); } catch { /* Keep the current tab's preference in memory. */ }
    window.dispatchEvent(new Event(menuChange));
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey ||
          !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => { input.current?.focus(); input.current?.select(); });
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  return (
    <aside className={styles.rail} data-open={open} aria-label="Studio tools">
      <div className={styles.masthead}>
        <div className={styles.mobileIdentity}>
          <Link href="/" prefetch={false} className={styles.wordmark} aria-label="WearBrief home">
            <span>WearBrief.</span><span>Studio</span>
          </Link>
          <span className={styles.mobileName}>{name}</span>
        </div>
        <button type="button" className={styles.menuButton} ref={toggle} aria-label="Workspace menu"
          aria-controls="workspace-navigation" aria-expanded={open}
          onClick={() => { setOpen(!open); setQuery(""); }}>
          {open ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
          <span>Tools</span>
        </button>
      </div>
      <nav id="workspace-navigation" ref={navigation} aria-label="Business workspace" className={styles.navigation}
        onKeyDown={event => {
          if (event.key === "Escape") {
            if (query) { setQuery(""); input.current?.focus(); }
            else if (open && toggle.current?.offsetWidth) { setOpen(false); toggle.current.focus(); }
          }
          if (!word || !(event.target instanceof HTMLAnchorElement) ||
              (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
          const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>("a[data-tool]"));
          const index = links.indexOf(event.target);
          if (index < 0) return;
          event.preventDefault();
          if (index === 0 && event.key === "ArrowUp") input.current?.focus();
          else links[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
        }}>
        <label className={styles.search}>
          <Search size={15} aria-hidden="true" />
          <input ref={input} type="search" value={query} placeholder="Find a tool" aria-label="Find a workspace tool" aria-keyshortcuts="Control+k Meta+k"
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === "ArrowDown" || (event.key === "Enter" && word)) {
                const first = navigation.current?.querySelector<HTMLAnchorElement>("a[data-tool]");
                if (!first) return;
                event.preventDefault();
                if (event.key === "Enter") first.click();
                else first.focus();
              }
            }} />
          <kbd aria-hidden="true">Ctrl/⌘ K</kbd>
        </label>
        <div className={styles.groups}>
          {groups.map(({ title, pages }) => {
            const expanded = Boolean(word) || !collapsed.includes(title);
            const groupId = "workspace-tools-" + title.toLowerCase().replaceAll(" ", "-");
            return <div className={styles.navGroup} key={title}>
              {title !== "Workspace" && (word ? <p className={styles.groupLabel}>{title}</p> :
                <button type="button" className={styles.groupToggle} aria-expanded={expanded} aria-controls={groupId}
                  onClick={() => toggleGroup(title)}>
                  {title}<ChevronDown size={13} aria-hidden="true" />
                </button>)}
              <div id={groupId} hidden={!expanded} className={styles.groupLinks}>
                {pages.map(({ path, label, tool }) => {
                  const Icon = icons[path];
                  const selected = !tool && (path === currentView || (path === "intelligence/ads" && currentView.startsWith("intelligence/ads/")));
                  const params = new URLSearchParams({ workspace });
                  if (tool) params.set("tool", tool);
                  return (
                    <WorkspaceNavLink key={tool || path} href={"/brands/" + path + "?" + params} className={styles.navItem}
                      onFollow={() => { setOpen(false); setQuery(""); }}
                      aria-current={selected ? "page" : undefined} data-tool>
                      <Icon aria-hidden="true" size={17} strokeWidth={1.65} /><span>{label}</span>
                    </WorkspaceNavLink>
                  );
                })}
              </div>
            </div>;
          })}
          {!groups.length && <p role="status" className={styles.noTools}>No matching tools.</p>}
        </div>
        {!word && <WorkspaceNavLink href="/account" className={styles.account} aria-label="Personal account">
          <span className={styles.avatar} aria-hidden="true">{name.trim().slice(0, 1).toUpperCase() || "W"}</span>
          <span className={styles.accountName}><strong>{name}</strong><span>Personal account</span></span>
          <ArrowUpRight size={15} aria-hidden="true" />
        </WorkspaceNavLink>}
      </nav>
    </aside>
  );
}

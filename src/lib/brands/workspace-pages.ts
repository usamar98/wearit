import { workspaceSectionFor, type WorkspacePath } from "./workspace-sections";

export type { WorkspacePath } from "./workspace-sections";

const pageTitles: Partial<Record<WorkspacePath, string>> = {
  dashboard: "Overview",
  "studio/image-ads": "Image ads",
  "studio/carousel-ads": "Carousel ads",
  "studio/video-ads": "Video ads",
};

export function workspacePage(path: string) {
  if (path === "settings" || path === "billing") {
    return { title: path === "settings" ? "Settings" : "Billing", section: "Account" };
  }
  const section = workspaceSectionFor(path);
  const page = section?.pages.find(([route]) => route === path);
  if (section && page) return { title: pageTitles[page[0]] ?? page[1], section: section.label };
}

export function workspaceDestination(pathname: string, search?: URLSearchParams) {
  if (!pathname.startsWith("/brands/")) return;
  const path = pathname.slice("/brands/".length).replace(/\/$/, "");
  if (/^intelligence\/ads\/[a-zA-Z0-9_-]{1,120}$/.test(path)) {
    return { view: "intelligence/ads", title: "Advertisement details", section: "AdRadar Intelligence" };
  }
  const view = path === "studio" ? "studio/photography" : path === "intelligence" ? "intelligence/ads" : path;
  const page = workspacePage(view);
  if (view === "dashboard" && search?.get("new") === "1" && !search.get("campaign")) {
    return { view, title: "Create campaign", section: "Brand Studio" };
  }
  if (page) return { ...page, view };
}

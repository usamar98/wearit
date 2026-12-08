export const workspaceSections = [
  { title: "Workspace", pages: [["dashboard", "Overview"]] },
  { title: "Discover", pages: [
    ["intelligence/demand", "Fashion Demand Radar"], ["intelligence/ads", "AdRadar"],
    ["intelligence/competitors", "Competitors"], ["intelligence/saved", "Saved ads"],
  ] },
  { title: "Campaigns", pages: [
    ["campaigns/planner", "Campaign Planner"], ["campaigns", "Campaign Builder"],
  ] },
  { title: "Creative studio", pages: [
    ["studio/photography", "Photography"], ["studio/image-ads", "Image ads"],
    ["studio/carousel-ads", "Carousel ads"], ["studio/video-ads", "Video ads"],
    ["studio/talking-ads", "Talking ads"], ["studio/brand-models", "Brand models"],
    ["studio/outfit-photos", "Outfit photography"], ["studio/media-tools", "Media tools"],
  ] },
  { title: "Brand and assets", pages: [
    ["products", "Products"], ["assets", "Asset library"], ["brand-kit", "Brand kit"],
  ] },
  { title: "Account", pages: [["billing", "Billing"], ["settings", "Settings"]] },
] as const;

export type WorkspacePath = typeof workspaceSections[number]["pages"][number][0];

export function workspacePage(path: string) {
  for (const section of workspaceSections) {
    const page = section.pages.find(([value]) => value === path);
    if (page) return { title: page[1], section: section.title };
  }
}

export function workspaceDestination(pathname: string) {
  if (!pathname.startsWith("/brands/")) return;
  const path = pathname.slice("/brands/".length).replace(/\/$/, "");
  if (/^intelligence\/ads\/[a-zA-Z0-9_-]{1,120}$/.test(path)) {
    return { view: "intelligence/ads", title: "Advertisement details", section: "Discover" };
  }
  const view = path === "studio" ? "studio/photography" : path === "intelligence" ? "intelligence/ads" : path;
  const page = workspacePage(view);
  if (page) return { ...page, view };
}

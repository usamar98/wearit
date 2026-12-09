import type { AdvancedTool } from "./advanced-tools";

export const studioSections = [
  { label: "Overview", path: "dashboard", pages: [["dashboard", "Overview"]] },
  { label: "Product to Ads", path: "product-to-ads", pages: [] },
  { label: "AI UGC Studio", path: "ugc-studio", pages: [["studio/talking-ads", "Talking ads"]] },
  { label: "AI Photography", path: "studio/photography", pages: [
    ["studio/photography", "Photography"], ["studio/brand-models", "Brand models"],
  ] },
  { label: "Ad Studio", path: "studio/image-ads", pages: [
    ["studio/image-ads", "Single image"], ["studio/carousel-ads", "Carousel"], ["studio/video-ads", "Fashion video"],
  ] },
  { label: "Collection Studio", path: "studio/outfit-photos", pages: [["studio/outfit-photos", "Outfit photography"]] },
  { label: "AdRadar Intelligence", path: "intelligence/ads", pages: [
    ["intelligence/ads", "AdRadar"], ["intelligence/demand", "Fashion Demand Radar"],
    ["intelligence/competitors", "Competitors"], ["intelligence/saved", "Saved ads"],
  ] },
  { label: "My Campaigns", path: "campaigns", pages: [
    ["campaigns", "Campaign Builder"], ["campaigns/planner", "Campaign Planner"],
  ] },
  { label: "Brand & Assets", path: "products", pages: [
    ["products", "Products"], ["assets", "Asset library"], ["brand-kit", "Brand kit"], ["studio/media-tools", "Media tools"],
  ] },
  { label: "Settings", path: "settings", pages: [["settings", "Settings"], ["billing", "Billing"]] },
] as const;

export type WorkspacePath = typeof studioSections[number]["pages"][number][0] | typeof studioSections[number]["path"];
export type WorkspaceNavContext = {
  campaign?: string;
  source?: string;
  sourceKind?: "photo" | "video";
  product?: string;
};

export function workspaceSectionFor(view: string) {
  const path = /^intelligence\/ads\/[a-zA-Z0-9_-]{1,120}$/.test(view) ? "intelligence/ads" : view;
  return studioSections.find(section => section.path === path || section.pages.some(([candidate]) => candidate === path));
}

// Forward only inputs that the destination accepts. A film handed to the video upscaler,
// for example, cannot be opened as the starting photo of a new ad.
export function workspaceSectionHref(path: WorkspacePath, workspace: string, context: WorkspaceNavContext = {}, tool?: AdvancedTool["key"]) {
  const params = new URLSearchParams({ workspace });
  if (path === "product-to-ads" || path === "ugc-studio") {
    params.set("new", "1");
    params.set("format", path === "ugc-studio" ? "creator" : "image");
    return "/brands/dashboard?" + params;
  }
  if (tool) params.set("tool", tool);
  const scopedStudio = path.startsWith("studio/") && path !== "studio/brand-models";
  if (context.campaign && (scopedStudio || path.startsWith("intelligence/") || path === "dashboard" || path === "campaigns" || path === "campaigns/planner")) {
    params.set("campaign", context.campaign);
  }
  if (context.product && (path === "campaigns/planner" || path === "studio/photography" || path === "studio/talking-ads" ||
      path === "studio/media-tools" || path === "studio/outfit-photos")) {
    params.set("product", context.product);
  }
  const needsVideo = path === "studio/media-tools" && tool === "video-upscale";
  if (scopedStudio && context.source && path !== "studio/outfit-photos" && (context.campaign || (needsVideo && context.product))) {
    if ((context.sourceKind === "video") === needsVideo) params.set("source", context.source);
  }
  return "/brands/" + path + "?" + params;
}

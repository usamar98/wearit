import type { AdvancedTool } from "./advanced-tools";

export const studioSections = [
  { label: "My campaigns", path: "dashboard", pages: [
    ["dashboard", "Campaign workflow"], ["campaigns", "Campaign Builder"], ["campaigns/planner", "Campaign Planner"],
  ] },
  { label: "Photography", path: "studio/photography", pages: [
    ["studio/photography", "Photography"], ["studio/outfit-photos", "Outfit photography"], ["studio/brand-models", "Brand models"],
  ] },
  { label: "Image & carousel ads", path: "studio/image-ads", pages: [
    ["studio/image-ads", "Single image"], ["studio/carousel-ads", "Carousel"],
  ] },
  { label: "Video ads", path: "studio/video-ads", pages: [
    ["studio/video-ads", "Fashion video"], ["studio/talking-ads", "Talking ads"],
  ] },
  { label: "Research", path: "intelligence/ads", pages: [
    ["intelligence/ads", "AdRadar"], ["intelligence/demand", "Fashion Demand Radar"],
    ["intelligence/competitors", "Competitors"], ["intelligence/saved", "Saved ads"],
  ] },
  { label: "Library", path: "products", pages: [
    ["products", "Products"], ["assets", "Asset library"], ["brand-kit", "Brand kit"], ["studio/media-tools", "Media tools"],
  ] },
] as const;

export type WorkspacePath = typeof studioSections[number]["pages"][number][0] | "billing" | "settings";
export type WorkspaceNavContext = {
  campaign?: string;
  source?: string;
  sourceKind?: "photo" | "video";
  product?: string;
};

export function workspaceSectionFor(view: string) {
  const path = /^intelligence\/ads\/[a-zA-Z0-9_-]{1,120}$/.test(view) ? "intelligence/ads" : view;
  return studioSections.find(section => section.pages.some(([candidate]) => candidate === path));
}

// Forward only inputs that the destination accepts. A film handed to the video upscaler,
// for example, cannot be opened as the starting photo of a new ad.
export function workspaceSectionHref(path: WorkspacePath, workspace: string, context: WorkspaceNavContext = {}, tool?: AdvancedTool["key"]) {
  const params = new URLSearchParams({ workspace });
  if (tool) params.set("tool", tool);
  const scopedStudio = path.startsWith("studio/") && path !== "studio/brand-models";
  if (context.campaign && (scopedStudio || path === "dashboard" || path === "campaigns" || path === "campaigns/planner")) {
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

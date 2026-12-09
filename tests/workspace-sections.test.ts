import test from "node:test";
import assert from "node:assert/strict";
import { studioSections, workspaceSectionFor, workspaceSectionHref } from "../src/lib/brands/workspace-sections";
import type { WorkspaceNavContext, WorkspacePath } from "../src/lib/brands/workspace-sections";
import type { AdvancedTool } from "../src/lib/brands/advanced-tools";

const photo: WorkspaceNavContext = { campaign: "spring", product: "blazer", source: "editorial", sourceKind: "photo" };
const film: WorkspaceNavContext = { ...photo, source: "runway", sourceKind: "video" };

function params(path: WorkspacePath, context: WorkspaceNavContext, tool?: AdvancedTool["key"]) {
  const href = workspaceSectionHref(path, "atelier", context, tool);
  const url = new URL(href, "https://wearbrief.com");
  assert.equal(url.pathname, "/brands/" + path);
  return Object.fromEntries(url.searchParams);
}

test("section links retain campaign, product and source only on destinations that accept them", () => {
  const workspace = { workspace: "atelier" };
  const campaign = { ...workspace, campaign: "spring" };
  for (const path of ["studio/image-ads", "studio/carousel-ads", "studio/video-ads"] as const) {
    assert.deepEqual(params(path, photo), { ...campaign, source: "editorial" });
    assert.deepEqual(params(path, film), campaign);
    assert.deepEqual(params(path, { source: "editorial" }), workspace);
  }
  assert.deepEqual(params("studio/photography", photo), { ...campaign, product: "blazer", source: "editorial" });
  assert.deepEqual(params("studio/outfit-photos", photo), { ...campaign, product: "blazer" });
  assert.deepEqual(params("campaigns/planner", photo), { ...campaign, product: "blazer" });
  assert.deepEqual(params("dashboard", photo), campaign);
  assert.deepEqual(params("campaigns", photo), campaign);
  assert.deepEqual(params("intelligence/ads", photo), campaign);
  for (const path of ["settings", "billing", "assets", "products", "brand-kit", "studio/brand-models"] as const) {
    assert.deepEqual(params(path, photo), workspace);
  }
});

test("media processing actions open with a compatible source and every ad detail belongs to Research", () => {
  const shared = { workspace: "atelier", campaign: "spring", product: "blazer" };
  const upscale = { ...shared, tool: "video-upscale" };
  const cutout = { ...shared, tool: "background-remove" };
  assert.deepEqual(params("studio/media-tools", film, "video-upscale"), { ...upscale, source: "runway" });
  assert.deepEqual(params("studio/media-tools", photo, "video-upscale"), upscale);
  assert.deepEqual(params("studio/media-tools", photo, "background-remove"), { ...cutout, source: "editorial" });
  assert.deepEqual(params("studio/media-tools", film, "background-remove"), cutout);
  const standalone = { sourceKind: "video" as const, source: "runway", product: "blazer" };
  assert.deepEqual(params("studio/media-tools", standalone, "video-upscale"),
    { workspace: "atelier", product: "blazer", tool: "video-upscale", source: "runway" });
  assert.deepEqual(params("studio/media-tools", { sourceKind: "video", source: "runway" }, "video-upscale"),
    { workspace: "atelier", tool: "video-upscale" });
  assert.equal(workspaceSectionFor("intelligence/ads/meta_123")?.label, "AdRadar Intelligence");
  assert.equal(workspaceSectionFor("intelligence/ads/invalid/route"), undefined);
});

test("the ten studio destinations keep each working tool discoverable", () => {
  assert.deepEqual(studioSections.map(section => section.label), ["Overview", "Product to Ads", "AI UGC Studio", "AI Photography",
    "Ad Studio", "Collection Studio", "AdRadar Intelligence", "My Campaigns", "Brand & Assets", "Settings"]);
  const pages = studioSections.flatMap(section => section.pages.map(([path]) => path));
  assert.equal(new Set(pages).size, pages.length);
  for (const page of pages) assert.ok(workspaceSectionFor(page));
  assert.equal(workspaceSectionHref("product-to-ads", "atelier", photo), "/brands/dashboard?workspace=atelier&new=1&format=image");
  assert.equal(workspaceSectionHref("ugc-studio", "atelier", photo), "/brands/dashboard?workspace=atelier&new=1&format=creator");
});

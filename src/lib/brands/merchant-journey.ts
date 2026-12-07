import { kitSchema, type Brief, type Kit } from "./content";

export const businessTypes = kitSchema.shape.businessType.unwrap().options;
export const firstOutputs = kitSchema.shape.firstOutput.unwrap().options;
export type FirstOutput = NonNullable<Kit["firstOutput"]>;
export const outputLabels: Record<FirstOutput, string> = {
  "Static ad": "Image advertisement",
  "Product photography": "Product photography",
  Video: "Five-second video",
  Carousel: "Carousel advertisement",
};

export function workspaceHref(
  path: string,
  workspace: string,
  extras: Record<string, string> = {},
) {
  return (
    "/brands/" + path + "?" + new URLSearchParams({ workspace, ...extras })
  );
}
export function resumeWorkspace(target: string, workspace: string) {
  const base = "https://wearit.invalid";
  const url = new URL(target, base);
  if (url.origin !== base || !url.pathname.startsWith("/brands/"))
    return workspaceHref("dashboard", workspace);
  url.searchParams.set("workspace", workspace);
  return url.pathname + "?" + url.searchParams;
}
export function outputStudio(output: Brief["outputs"][number] | undefined) {
  if (output === "Video") return "studio/video-ads";
  if (output === "Carousel") return "studio/carousel-ads";
  if (
    output === "Product photography" ||
    output === "Lifestyle" ||
    output === "Product demonstration"
  )
    return "studio/photography";
  return "studio/image-ads";
}
export async function saveWorkspace(body: Record<string, unknown>) {
  const response = await fetch("/api/brands/workspace", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Could not save.");
  return data;
}

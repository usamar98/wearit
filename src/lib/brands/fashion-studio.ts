import { bananaKeys, speechEngines } from "./studio-engines";
import type { ModelKey } from "./fal-contract";

export const ugcModels = [
  ...speechEngines,
  "talking-ad",
  "video-fashion-film-audio",
] as const;
export type UgcModel = (typeof ugcModels)[number];
export function isUgcModel(key: string | undefined): key is UgcModel {
  return ugcModels.some((model) => model === key);
}

export const studioModels = [
  ...bananaKeys,
  "video-muse",
  "video-kling45",
  "video-draft",
  "video-finish",
  "video-motion",
  "motion-transfer",
  "standard",
  "advanced",
  "editorial",
  "video-standard",
  "video-pro",
  "video-cinema",
  "video-minimax",
  ...ugcModels,
] as const satisfies readonly ModelKey[];
export type StudioModel = (typeof studioModels)[number];
export function inStudio(key: string | undefined): key is StudioModel {
  return studioModels.some((model) => model === key);
}
export type StudioView =
  | "explore"
  | "photo"
  | "video"
  | "projects"
  | "campaign"
  | "ugc";
export type CreationMode = Exclude<StudioView, "explore" | "projects">;
export type StudioProject = {
  id: string;
  name: string;
  product: { id: string; name: string; asset_id: string | null } | null;
  cover: string | null;
};
export type StudioSession = {
  signedIn: boolean;
  workspace: string;
  canEdit: boolean;
  memberships: { id: string; name: string }[];
  projects: StudioProject[];
  more: boolean;
  unavailable?: boolean;
};

export function studioHref(
  view: StudioView,
  workspace = "",
  project = "",
  preset = "",
  source = "",
  page = 1,
) {
  const params = new URLSearchParams();
  if (view !== "explore") params.set("view", view);
  if (workspace) params.set("workspace", workspace);
  if (project) params.set("campaign", project);
  if (preset) params.set("preset", preset);
  if (source) params.set("source", source);
  if (page > 1) params.set("page", String(page));
  return "/brands/dashboard" + (params.size ? "?" + params : "");
}

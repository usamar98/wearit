import type { Asset, Brief, Design } from "./content";
import type { StoredPlan } from "./campaign-planner";

export type CampaignPackage = {
  id: string;
  name: string;
  brief: Brief;
  planner?: StoredPlan;
  supportsVariants?: boolean;
  designs: {
    kind: "image" | "carousel";
    variant?: number;
    label?: string | null;
    approved: boolean;
    revision: number;
    design: Design;
  }[];
  assets: Asset[];
};

export function approvedPackage(record: CampaignPackage): CampaignPackage {
  return {
    ...record,
    assets: record.assets.filter((asset) => asset.approved),
    designs: record.designs.filter((version) => version.approved),
  };
}

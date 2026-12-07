import type { Asset, Brief, Design } from "./content";

export type CampaignPackage = {
  id: string;
  name: string;
  brief: Brief;
  designs: {
    kind: "image" | "carousel";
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

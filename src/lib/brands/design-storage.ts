import { PlatformError, type adminDb } from "@/lib/platform/server";
import type { Campaign, Design } from "./content";

export type DesignKind = "image" | "carousel";
type DesignVersion = Pick<Campaign, "design" | "revision" | "approved"> & {label?: string | null};

export function designKind(design: Design): DesignKind {
  return design.cards.length === 1 ? "image" : "carousel";
}

export async function readDesignSlot(db: ReturnType<typeof adminDb>, workspace: string, campaign: string, kind: DesignKind, variant=1) {
  const base = (fields:string) => db.from("brand_campaign_designs")
    .select(fields).eq("workspace_id", workspace).eq("campaign_id", campaign).eq("kind", kind);
  let { data, error } = await base("design,revision,approved,label").eq("variant",variant).maybeSingle();
  const missingVariant = error?.code === "42703" || error?.code === "PGRST204";
  if (missingVariant && variant === 1) ({data,error}=await base("design,revision,approved").maybeSingle());
  if (error) {
    const missingTable = error.code === "PGRST205" ||
      (error.code === "42P01" && /\bbrand_campaign_designs\b/i.test(error.message));
    if (variant>1 && (missingVariant || missingTable)) throw new PlatformError(503,"Additional designs require the campaign variants database update.");
    if (!missingTable) throw new PlatformError(503, "The saved campaign design is temporarily unavailable.");
  }
  return { separateFormats: !error, version: data as unknown as DesignVersion | null };
}

export async function readLegacyDesign(db: ReturnType<typeof adminDb>, workspace: string, campaign: string) {
  const { data, error } = await db.from("brand_campaigns").select("design,revision,approved")
    .eq("workspace_id", workspace).eq("id", campaign).maybeSingle();
  if (error) throw new PlatformError(503, "The saved campaign design is temporarily unavailable.");
  if (!data) throw new PlatformError(404, "Campaign unavailable.");
  return data as DesignVersion;
}

export function formatConflictMessage(existing: DesignKind) {
  const name = existing === "image" ? "image ad" : "carousel";
  return `This campaign already has a saved ${name}. Create another campaign for this format, or open the saved ${name}.`;
}

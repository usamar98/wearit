import { createHash } from "node:crypto";
import { adminDb } from "@/lib/platform/server";
import { growthEnabled } from "./events";
import { growthIdentity, sendGA } from "./server";
type BrandAction =
  | "brand_product_uploaded"
  | "brand_ad_search_performed"
  | "brand_generation_started"
  | "brand_checkout_started";
const contextHash = (action: string, key: string) =>
  createHash("sha256")
    .update(action + "/" + key)
    .digest("hex");
export async function brandGrowth(action: BrandAction, key: string) {
  if (!growthEnabled) return;
  try {
    const identity = await growthIdentity();
    if (!identity) return;
    const result = await adminDb().rpc("brand_record_growth", {
      p_visitor: identity.visitor,
      p_session: identity.session,
      p_name: action,
      p_context: contextHash(action, key),
    });
    if (result.data === true) await sendGA(identity.visitor, action);
  } catch {
    /* Optional measurement must not interrupt the operation. */
  }
}
export async function completeBrandGrowth(
  start: "brand_generation_started" | "brand_checkout_started",
  key: string,
) {
  if (!growthEnabled) return;
  try {
    // The stored opt-in start event is deleted on consent withdrawal. A webhook
    // can count a completion only while that event still exists.
    await adminDb().rpc("brand_complete_growth", {
      p_started: start,
      p_context: contextHash(start, key),
    });
  } catch {
    /* Payment and provider settlement stay independent of measurement. */
  }
}

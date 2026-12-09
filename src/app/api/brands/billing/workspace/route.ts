import { NextResponse } from "next/server";
import { brandBillingLive } from "@/lib/brands/billing-mode";
import { isBusinessOfferId } from "@/lib/brands/plans";
import { adminDb, appUrl, formError, PlatformError, requireUser, verifyOrigin } from "@/lib/platform/server";

export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const user = await requireUser();
    const form = await request.formData();
    const plan = form.get("plan");
    const db = adminDb();
    const membership = await db.from("brand_members").select("workspace_id")
      .eq("user_id", user.id).order("workspace_id").limit(1).maybeSingle();
    if (membership.error) throw new PlatformError(503, "Your billing account could not be loaded.");
    let workspace: string | undefined = membership.data?.workspace_id;
    if (!workspace) {
      // The owner's stable onboarding key makes repeated or simultaneous submissions idempotent.
      const created = await db.rpc("brand_onboard_workspace", {
        p_user: user.id, p_key: user.id, p_name: "Business account", p_business_type: null,
        p_output: null, p_live: brandBillingLive(),
      });
      if (created.error || !created.data) throw new PlatformError(409, "Your billing account could not be opened. Please try again.");
      workspace = String(created.data);
    }
    const target = appUrl("/brands/billing");
    target.searchParams.set("workspace", workspace);
    if (isBusinessOfferId(plan)) {
      target.searchParams.set("plan", plan);
      target.hash = "offer-" + plan;
    }
    return NextResponse.redirect(target, 303);
  } catch (error) {
    return formError(error, request, "/brands/billing");
  }
}

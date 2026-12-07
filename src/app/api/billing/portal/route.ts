import { NextResponse } from "next/server";
import {
  appUrl,
  requireUser,
  verifyOrigin,
  formError,
  PlatformError,
} from "@/lib/platform/server";
import { customerFor, stripeClient } from "@/lib/platform/billing";
export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const user = await requireUser(),
      customer = await customerFor(user, false);
    if (!customer)
      throw new PlatformError(
        400,
        "Make a WearBrief purchase to open your billing portal.",
      );
    const config = process.env.STRIPE_PORTAL_CONFIGURATION_ID;
    if (!config)
      throw new PlatformError(
        503,
        "The WearBrief billing portal is awaiting configuration.",
      );
    const session = await stripeClient().billingPortal.sessions.create({
      configuration: config,
      customer,
      return_url: appUrl("/billing").href,
    });
    return NextResponse.redirect(session.url, 303);
  } catch (error) {
    return formError(error, request, "/billing");
  }
}

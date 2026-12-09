import { NextResponse } from "next/server";
import { z } from "zod";
import {
  appUrl,
  requireUser,
  verifyOrigin,
  formError,
  PlatformError,
  adminDb,
} from "@/lib/platform/server";
import { customerFor, stripeClient } from "@/lib/platform/billing";
import { membershipPurchases } from "@/lib/platform/plans";
import { memberGrowth } from "@/lib/growth/server";
export async function POST(request: Request) {
  try {
    verifyOrigin(request);
    const user = await requireUser();
    const input = await request.formData();
    const plan = membershipPurchases().find((p) => p.id === input.get("plan"));
    if (!plan) throw new PlatformError(400, "This purchase is unavailable.");
    const requestKey = z.uuid().safeParse(input.get("requestKey"));
    if (!requestKey.success)
      throw new PlatformError(400, "Please reopen your billing page.");
    const stripe = stripeClient(),
      customer = await customerFor(user, true);
    if (!customer)
      throw new PlatformError(503, "Could not open the billing profile.");
    const price = await stripe.prices.retrieve(plan.priceId);
    if (
      !price.active ||
      price.currency !== "usd" ||
      price.unit_amount !== plan.price * 100 ||
      (price.recurring?.interval ?? "one-time") !== plan.term ||
      (price.recurring && price.recurring.interval_count !== 1)
    )
      throw new PlatformError(503, "The configured Stripe price needs review.");
    const metadata = { app: "wearit", user_id: user.id, plan: plan.id };
    let attempt = requestKey.data as string;
    let expiresAt: number | undefined;
    if (plan.recurring) {
      const subs = await stripe.subscriptions.list({
        customer,
        limit: 20,
        status: "all",
      });
      if (
        subs.data.some(
          (s) =>
            s.metadata.app === "wearit" &&
            !["canceled", "incomplete_expired"].includes(s.status),
        )
      )
        throw new PlatformError(
          409,
          "You already have a subscription. Open the billing portal to manage it.",
        );
      const { data, error } = await adminDb().rpc("wearit_checkout_claim", {
        p_user: user.id,
        p_plan: plan.id,
        p_key: attempt,
      });
      if (error)
        throw new PlatformError(
          409,
          "Finish the subscription checkout you already opened, or try again after its expiration.",
        );
      attempt = data.attempt;
      expiresAt = Number(data.expires);
    }
    const session = await stripe.checkout.sessions.create(
      {
        mode: plan.recurring ? "subscription" : "payment",
        customer,
        client_reference_id: user.id,
        expires_at: expiresAt,
        line_items: [{ price: plan.priceId, quantity: 1 }],
        metadata,
        allowed_payment_method_types: ["card"],
        ...(plan.recurring
          ? { subscription_data: { metadata } }
          : {
              payment_intent_data: {
                metadata,
                statement_descriptor_suffix: "WEARIT",
              },
            }),
        automatic_tax: { enabled: process.env.STRIPE_AUTOMATIC_TAX === "true" },
        customer_update: { address: "auto" },
        success_url: appUrl("/billing?payment=received").href,
        cancel_url: appUrl("/billing?payment=cancelled").href,
      },
      { idempotencyKey: `wearit:checkout:${user.id}:${attempt}` },
    );
    if (!session.url)
      throw new PlatformError(
        409,
        "This checkout is closed. Refresh your billing page.",
      );
    await memberGrowth("checkout_started", user.id, session.id);
    return NextResponse.redirect(session.url, 303);
  } catch (error) {
    return formError(error, request, "/billing");
  }
}

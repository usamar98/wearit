import { stripeClient, handleBillingEvent } from "@/lib/platform/billing";
import { handleLookPayment } from "@/lib/outfits/payment";
import { errorResponse, PlatformError } from "@/lib/platform/server";
export async function POST(request: Request) {
  try {
    const stripe = stripeClient(),
      secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret)
      throw new PlatformError(
        503,
        "The webhook secret is awaiting configuration.",
      );
    const signature = request.headers.get("stripe-signature");
    if (!signature) throw new PlatformError(400, "Missing event signature.");
    const body = await request.text();
    let event;
    try {
      event = stripe.webhooks.constructEvent(body, signature, secret);
    } catch {
      throw new PlatformError(400, "Invalid event signature.");
    }
    if (event.livemode !== !!process.env.STRIPE_SECRET_KEY?.includes("_live_"))
      throw new PlatformError(400, "Incorrect Stripe environment.");
    if (!(await handleLookPayment(event))) await handleBillingEvent(event, stripe);
    return Response.json({ received: true });
  } catch (error) {
    return errorResponse(error);
  }
}

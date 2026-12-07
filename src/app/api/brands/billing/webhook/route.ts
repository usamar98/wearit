import {brandBillingLive} from "@/lib/brands/billing-mode";
import { NextResponse } from "next/server";
import { applyBrandBillingEvent, brandStripe } from "@/lib/brands/billing";
import { errorResponse, PlatformError } from "@/lib/platform/server";
export const runtime = "nodejs";
async function webhookBody(request: Request) {
  const limit = 1024 * 1024;
  if (Number(request.headers.get("content-length")) > limit)
    throw new PlatformError(413, "Stripe event is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new PlatformError(400, "Missing Stripe event.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new PlatformError(413, "Stripe event is too large.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}
export async function POST(request: Request) {
  try {
    const secret = brandBillingLive()?process.env.STRIPE_BRANDS_LIVE_WEBHOOK_SECRET:process.env.STRIPE_BRANDS_WEBHOOK_SECRET,
      signature = request.headers.get("stripe-signature");
    if (!secret)
      throw new PlatformError(
        503,
        "The business webhook is awaiting configuration.",
      );
    if (!signature) throw new PlatformError(400, "Missing Stripe signature.");
    const stripe = brandStripe(),
      body = await webhookBody(request);
    let event;
    try {
      event = stripe.webhooks.constructEvent(body, signature, secret);
    } catch {
      throw new PlatformError(400, "Invalid Stripe signature.");
    }
    await applyBrandBillingEvent(event, stripe);
    return NextResponse.json({ received: true });
  } catch (error) {
    return errorResponse(error);
  }
}

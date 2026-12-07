import Stripe from "stripe";
import {brandBillingLive,brandTestCheckoutAllowed} from "./billing-mode";
import { adminDb, appUrl, PlatformError } from "@/lib/platform/server";
import { objectId } from "@/lib/platform/billing";
import { brandDbError, brandWorkspaceAccess } from "./credits";
import { brandPlan, type BrandPlan } from "./plans";
import { brandGrowth, completeBrandGrowth } from "@/lib/growth/brands";

type Order = {
  id: string;
  owner_id: string;
  workspace_id: string;
  plan: BrandPlan;
  price_id: string;
  list_cents: number;
  live_mode?: boolean;
  created_at: string;
  session_id: string | null;
  checkout_url: string | null;
  checkout_expires: string | null;
};
const brandApp = "wearit_brands";
export {brandTestCheckoutAllowed} from "./billing-mode";
export function brandStripe() {
  const live=brandBillingLive();
  const key = live ? process.env.STRIPE_BRANDS_LIVE_SECRET_KEY : process.env.STRIPE_BRANDS_SECRET_KEY || process.env.STRIPE_SECRET_KEY;
  if (!key || !(live?/^(sk|rk)_live_/:/^(sk|rk)_test_/).test(key))
    throw new PlatformError(
      503,
      live ? "Business checkout requires Stripe live configuration." : "Business checkout requires Stripe test configuration.",
    );
  return new Stripe(key, { maxNetworkRetries: 2, timeout: 12000 });
}
export async function brandCheckout(
  user: { id: string; email?: string },
  workspaceId: string,
  planId: BrandPlan,
  key: string,
) {
  await brandWorkspaceAccess(workspaceId, user.id, true);
  // A test card must never give an arbitrary visitor access to paid provider jobs on a hosted app.
  const live=brandBillingLive();
  if (live && !process.env.STRIPE_BRANDS_LIVE_WEBHOOK_SECRET) throw new PlatformError(503,"Business payment fulfillment is awaiting configuration.");
  if (!live && !brandTestCheckoutAllowed(user.id))
    throw new PlatformError(
      403,
      "Hosted business checkout is available to approved test accounts.",
    );
  const stripe = brandStripe(),
    plan = brandPlan(planId),
    db = adminDb();
  if (!plan.priceId)
    throw new PlatformError(
      503,
      "This founding package is awaiting its configured price.",
    );
  const { data, error } = await db.rpc("brand_open_checkout_order", {
    ...(live?{p_live:true}:{}),
    p_owner: user.id,
    p_workspace: workspaceId,
    p_key: key,
    p_plan: plan.id,
    p_price: plan.priceId,
    p_cents: plan.cents,
    p_generation: plan.generation,
    p_research: plan.research,
    p_workspaces: plan.workspaceLimit,
  });
  if (error) brandDbError(error);
  const order = data as Order;
  if (Boolean(order.live_mode)!==live) throw new PlatformError(409,"Open a new checkout in this environment.");
  if (order.workspace_id !== workspaceId || order.plan !== planId)
    throw new PlatformError(409, "Use a new checkout for a different package.");
  if (
    order.session_id &&
    order.checkout_url &&
    Date.parse(order.checkout_expires ?? "") > Date.now()
  )
    return order.checkout_url;
  if (
    order.session_id ||
    Date.parse(order.created_at) < Date.now() - 23 * 3600_000
  )
    throw new PlatformError(
      409,
      "This checkout expired. Start a new checkout.",
    );
  const price = await stripe.prices.retrieve(order.price_id);
  if (
    !price.active ||
    price.livemode !== live ||
    price.currency !== "usd" ||
    price.type !== "one_time" ||
    price.unit_amount !== order.list_cents ||
    price.billing_scheme !== "per_unit"
  )
    throw new PlatformError(
      503,
      "The configured "+(live?"live":"test")+" price does not match the founding package.",
    );
  const metadata = { app: brandApp, order_id: order.id };
  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      line_items: [{ price: order.price_id, quantity: 1 }],
      customer_creation: "always",
      customer_email: user.email,
      metadata,
      payment_intent_data: { metadata },
      allow_promotion_codes: true,
      adaptive_pricing: { enabled: false },
      automatic_tax: { enabled: process.env.STRIPE_BRANDS_AUTOMATIC_TAX==="true" },
      success_url: appUrl(
        "/brands/billing?checkout=returned&workspace=" + workspaceId,
      ).href,
      cancel_url: appUrl("/brands/billing?workspace=" + workspaceId).href,
      client_reference_id: order.id,
    },
    { idempotencyKey: "wearit-brands:checkout:" + order.id },
  );
  if (session.livemode !== live || !session.url)
    throw new PlatformError(503, "Stripe checkout is unavailable.");
  const saved = await db
    .from("brand_checkout_orders")
    .update({
      session_id: session.id,
      checkout_url: session.url,
      checkout_expires: new Date(session.expires_at * 1000).toISOString(),
    })
    .eq("id", order.id);
  if (saved.error) brandDbError(saved.error);
  await brandGrowth("brand_checkout_started", order.id);
  return session.url;
}
export function validateBrandPayment(
  order: Order,
  session: Stripe.Checkout.Session,
  items: Stripe.ApiList<Stripe.LineItem>,
) {
  const line = items.data[0],
    price = line?.price,
    discount = session.total_details?.amount_discount ?? 0,
    tax = session.total_details?.amount_tax ?? 0,
    discountedPrice = order.list_cents - discount;
  // An unspecified Stripe price inherits the account's tax treatment. The
  // independently fetched line has a final total even when tax rates are omitted.
  const inclusive = price?.tax_behavior !== "exclusive" && session.amount_total === discountedPrice;
  const exclusive = price?.tax_behavior !== "inclusive" && session.amount_total === discountedPrice + tax;
  return (
    session.livemode === Boolean(order.live_mode) &&
    session.metadata?.app === brandApp &&
    session.metadata.order_id === order.id &&
    session.client_reference_id === order.id &&
    (!order.session_id || session.id === order.session_id) &&
    session.mode === "payment" &&
    session.payment_status === "paid" &&
    session.currency === "usd" &&
    Boolean(objectId(session.payment_intent)) &&
    !items.has_more &&
    items.data.length === 1 &&
    line.quantity === 1 &&
    price?.id === order.price_id &&
    price.livemode === Boolean(order.live_mode) &&
    price.type === "one_time" &&
    price.unit_amount === order.list_cents &&
    price.currency === "usd" &&
    session.amount_subtotal === line.amount_subtotal &&
    (line.amount_subtotal === order.list_cents || (inclusive && tax > 0 && line.amount_subtotal > 0 && line.amount_subtotal < order.list_cents)) &&
    Number.isSafeInteger(discount) &&
    discount >= 0 && discount < order.list_cents &&
    (session.amount_total ?? 0) > tax &&
    Number.isSafeInteger(tax) && tax>=0 &&
    (!session.automatic_tax?.enabled || session.automatic_tax.status==="complete") &&
    (tax===0 || session.automatic_tax?.enabled===true) &&
    (inclusive || exclusive) &&
    line.amount_discount === discount &&
    line.amount_tax === tax &&
    line.amount_total === session.amount_total
  );
}
export async function applyBrandBillingEvent(
  event: Stripe.Event,
  stripe: Stripe,
) {
  const live=brandBillingLive();
  if (event.livemode !== live) throw new PlatformError(400,live?"Expected a live event.":"Expected a test event.");
  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object;
    if (session.metadata?.app !== brandApp || session.payment_status !== "paid")
      return;
    const { data, error } = await adminDb()
      .from("brand_checkout_orders")
      .select("*")
      .eq("id", session.metadata.order_id)
      .single();
    if (error) brandDbError(error);
    const items = await stripe.checkout.sessions.listLineItems(session.id, {
      limit: 2,
    });
    if (Boolean(data.live_mode)!==live || !validateBrandPayment(data as Order, session, items))
      throw new PlatformError(
        400,
        "Payment settlement does not match the saved order.",
      );
    const paid = await adminDb().rpc("brand_confirm_payment", {
      p_order: data.id,
      p_session: session.id,
      p_intent: objectId(session.payment_intent),
      p_customer: objectId(session.customer),
      p_paid: session.amount_total! - (session.total_details?.amount_tax ?? 0),
      p_purchased: new Date(event.created * 1000).toISOString(),
    });
    if (paid.error) brandDbError(paid.error);
    await completeBrandGrowth("brand_checkout_started", data.id,live);
  } else if (
    event.type === "charge.refunded" ||
    event.type === "charge.dispute.created" ||
    event.type === "charge.dispute.funds_withdrawn"
  ) {
    const intentId = objectId(event.data.object.payment_intent);
    if (!intentId) return;
    const intent = await stripe.paymentIntents.retrieve(intentId);
    if (intent.livemode !== live || intent.metadata.app !== brandApp) return;
    const held = await adminDb().rpc("brand_hold_payment", {
      p_event: event.id,
      p_intent: intentId,
      p_reason: event.type,
    });
    if (held.error) brandDbError(held.error);
  }
}
export async function brandPortal(
  workspaceId: string,
  userId: string,
  purchaseId: string,
) {
  await brandWorkspaceAccess(workspaceId, userId, true);
  const { data, error } = await adminDb()
    .from("brand_entitlements")
    .select("customer_id")
    .eq("owner_id", userId)
    .eq("id", purchaseId)
    .eq("live_mode",brandBillingLive())
    .maybeSingle();
  if (error) brandDbError(error);
  if (!data?.customer_id)
    throw new PlatformError(
      404,
      "No Stripe billing account for this purchase.",
    );
  return (
    await brandStripe().billingPortal.sessions.create({
      customer: data.customer_id,
      return_url: appUrl("/brands/billing?workspace=" + workspaceId).href,
    })
  ).url;
}

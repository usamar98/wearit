import { isStudioOffer, type StudioOffer } from "./studio-plans";
import Stripe from "stripe";
import {brandBillingLive,brandTestCheckoutAllowed} from "./billing-mode";
import { adminDb, appUrl, PlatformError } from "@/lib/platform/server";
import { objectId } from "@/lib/platform/billing";
import { brandDbError, brandWorkspaceAccess } from "./credits";
import { businessCutoverMs, businessOffer, businessOfferOpen, isBusinessOfferId, type BrandPlan, type BusinessOfferId } from "./plans";
import { brandGrowth, completeBrandGrowth } from "@/lib/growth/brands";

type Order = {
  id: string;
  owner_id: string;
  workspace_id: string;
  plan: BrandPlan;
  offer?: BusinessOfferId | null;
  subscription_id?: string | null;
  customer_id?: string | null;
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

async function verifiedOfferPrice(stripe: Stripe, id: string, cents: number, interval: "month" | "year" | null, live: boolean) {
  const price = await stripe.prices.retrieve(id).catch(error => {
    if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "resource_missing")
      throw new PlatformError(503, "The configured Stripe price could not be found.");
    throw error;
  });
  if (!price.active || price.livemode !== live || price.currency !== "usd" || price.unit_amount !== cents ||
      price.billing_scheme !== "per_unit" || price.type !== (interval ? "recurring" : "one_time") ||
      (interval && (price.recurring?.interval !== interval || price.recurring.interval_count !== 1 || price.recurring.usage_type !== "licensed")))
    throw new PlatformError(503, `The configured ${live ? "live" : "test"} price does not match the business offer.`);
  return price;
}

export async function brandCheckout(
  user: { id: string; email?: string },
  workspaceId: string,
  offerId: BusinessOfferId | StudioOffer,
  key: string,
) {
  await brandWorkspaceAccess(workspaceId, user.id, true);
  function ensureOpen() {
    if (isStudioOffer(offerId)) return;
    if (!isBusinessOfferId(offerId) || !businessOfferOpen(offerId, Date.now()))
      throw new PlatformError(409, "This offer is unavailable. Choose a current business plan.");
  }
  ensureOpen();
  // A test card must never give an arbitrary visitor access to paid provider jobs on a hosted app.
  const live=brandBillingLive();
  if (live && !process.env.STRIPE_BRANDS_LIVE_WEBHOOK_SECRET) throw new PlatformError(503,"Business payment fulfillment is awaiting configuration.");
  if (!live && !brandTestCheckoutAllowed(user.id))
    throw new PlatformError(
      403,
      "Hosted business checkout is available to approved test accounts.",
    );
  const stripe = brandStripe(),
    plan = businessOffer(offerId),
    db = adminDb();
  // An existing request retains its quote even after the configured price changes.
  const prior = await db.from("brand_checkout_orders").select("price_id,list_cents")
    .eq("owner_id", user.id).eq("request_key", key).maybeSingle();
  if (prior.error) brandDbError(prior.error);
  const quotedId = prior.data?.price_id ?? plan.priceId;
  if (!quotedId)
    throw new PlatformError(
      503,
      "This business offer is awaiting its configured Stripe price.",
    );
  // Reject a wrong Stripe ID before it can reserve the owner's checkout slot.
  const candidate = prior.data ? null : await verifiedOfferPrice(stripe, quotedId, plan.cents, plan.interval, live);
  ensureOpen();
  const { data, error } = await db.rpc("brand_open_offer_order", {
    p_live: live,
    p_owner: user.id,
    p_workspace: workspaceId,
    p_key: key,
    p_offer: plan.id,
    p_price: quotedId,
    p_cents: prior.data?.list_cents ?? plan.cents,
    p_generation: plan.generation,
    p_research: plan.research,
    p_workspaces: plan.workspaceLimit,
  });
  if (error) brandDbError(error);
  const order = data as Order;
  if (Boolean(order.live_mode)!==live) throw new PlatformError(409,"Open a new checkout in this environment.");
  if (order.owner_id !== user.id || order.workspace_id !== workspaceId || order.offer !== plan.period || order.plan !== plan.tier || order.list_cents !== plan.cents)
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
  if (!candidate || candidate.id !== order.price_id || candidate.unit_amount !== order.list_cents)
    await verifiedOfferPrice(stripe, order.price_id, order.list_cents, plan.interval, live);
  ensureOpen();
  const metadata = { app: brandApp, order_id: order.id, owner_id: order.owner_id, offer: plan.period };
  // Stripe needs at least 30 minutes. Derive the deadline from the saved order
  // so a retry with the same idempotency key submits the identical payload.
  const opened = Date.parse(order.created_at);
  const deadline = order.checkout_expires ? Date.parse(order.checkout_expires) :
    offerId === "lifetime"
      ? Math.min(opened + 23 * 3600_000, Math.max(businessCutoverMs, opened + 31 * 60_000))
      : opened + 23 * 3600_000;
  const expiry = Math.floor(deadline / 1000);
  if (expiry * 1000 < Date.now() + 30 * 60_000)
    throw new PlatformError(409, "This checkout expired. Start a new checkout.");
  const session = await stripe.checkout.sessions.create(
    {
      ...(plan.interval
        ? { mode: "subscription", subscription_data: { metadata } }
        : { mode: "payment", customer_creation: "always", payment_intent_data: { metadata } }),
      line_items: [{ price: order.price_id, quantity: 1 }],
      customer_email: user.email,
      metadata,
      expires_at: expiry,
      adaptive_pricing: { enabled: false },
      automatic_tax: { enabled: process.env.STRIPE_BRANDS_AUTOMATIC_TAX==="true" },
      success_url: appUrl(
        "/brands/billing?checkout=returned&workspace=" + workspaceId,
      ).href,
      cancel_url: appUrl("/brands/billing?checkout=cancelled&workspace=" + workspaceId).href,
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
    (!order.offer || (order.offer === "lifetime" && session.metadata?.owner_id === order.owner_id && session.metadata.offer === order.offer)) &&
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
async function checkoutOrder(id: string): Promise<Order> {
  const { data, error } = await adminDb().from("brand_checkout_orders").select("*").eq("id", id).single();
  if (error) brandDbError(error);
  if (Boolean(data.live_mode) !== brandBillingLive())
    throw new PlatformError(400, "Payment environment does not match the order.");
  return data as Order;
}

function recurringOrder(order: Order, metadata: Stripe.Metadata | null, customer: string | null, sub: string | null) {
  if ((order.offer !== "monthly" && order.offer !== "yearly") || !metadata ||
      metadata.app !== brandApp || metadata.order_id !== order.id ||
      metadata.owner_id !== order.owner_id || metadata.offer !== order.offer || !customer || !sub ||
      (order.customer_id && customer !== order.customer_id) || (order.subscription_id && sub !== order.subscription_id))
    throw new PlatformError(400, "Subscription does not match the original checkout.");
}

async function bindSession(order: Order, session: Stripe.Checkout.Session) {
  const customer = objectId(session.customer), sub = objectId(session.subscription);
  recurringOrder(order, session.metadata, customer, sub);
  if (session.livemode !== Boolean(order.live_mode) || session.mode !== "subscription" ||
      session.client_reference_id !== order.id || (order.session_id && order.session_id !== session.id))
    throw new PlatformError(400, "Subscription checkout does not match the saved order.");
  const { error } = await adminDb().rpc("brand_bind_subscription", {
    p_order: order.id, p_session: session.id, p_subscription: sub, p_customer: customer,
  });
  if (error) brandDbError(error);
}

// An invoice or a cancellation can arrive before the checkout-completed event.
async function ensureSubscription(stripe: Stripe, order: Order, metadata: Stripe.Metadata | null, customer: string | null, subscription: string) {
  recurringOrder(order, metadata, customer, subscription);
  if (order.subscription_id && order.customer_id) return;
  const sessions = await stripe.checkout.sessions.list({ subscription, limit: 2 });
  const session = sessions.data[0];
  if (!session || sessions.has_more || sessions.data.length !== 1 || objectId(session.customer) !== customer ||
      objectId(session.subscription) !== subscription)
    throw new PlatformError(503, "Waiting for the subscription checkout to be available.");
  await bindSession(order, session);
}

async function settleInvoice(stripe: Stripe, invoice: Stripe.Invoice) {
  const details = invoice.parent?.subscription_details;
  if (details?.metadata?.app !== brandApp || invoice.status !== "paid" ||
      !["subscription_create", "subscription_cycle"].includes(invoice.billing_reason || "")) return;
  const order = await checkoutOrder(details.metadata.order_id);
  const sub = objectId(details.subscription), customer = objectId(invoice.customer);
  if (!sub || !customer) throw new PlatformError(400, "Missing subscription billing identifiers.");
  await ensureSubscription(stripe, order, details.metadata, customer, sub);
  const line = invoice.lines.data[0];
  const item = line?.parent?.subscription_item_details;
  const totalTax = (invoice.total_taxes ?? []).reduce((n, tax) => n + tax.amount, 0);
  const exclusiveTax = (invoice.total_taxes ?? []).reduce((n, tax) => n + (tax.tax_behavior === "exclusive" ? tax.amount : 0), 0);
  const discount = (invoice.total_discount_amounts ?? []).reduce((n, entry) => n + entry.amount, 0);
  const net = invoice.amount_paid - totalTax;
  if (invoice.livemode !== Boolean(order.live_mode) || invoice.currency !== "usd" || invoice.total !== invoice.amount_paid ||
      invoice.total !== order.list_cents - discount + exclusiveTax || net <= 0 || net > order.list_cents ||
      (invoice.automatic_tax?.enabled && invoice.automatic_tax.status !== "complete") ||
      invoice.lines.has_more || invoice.lines.data.length !== 1 || !item || item.proration || item.subscription !== sub ||
      line.currency !== "usd" || line.quantity !== 1 || objectId(line.pricing?.price_details?.price) !== order.price_id ||
      line.period.end <= line.period.start)
    throw new PlatformError(400, "Invoice settlement does not match the saved business offer.");
  const payments = await stripe.invoicePayments.list({ invoice: invoice.id, status: "paid", limit: 2 });
  const payment = payments.data[0], intent = objectId(payment?.payment.payment_intent);
  if (payments.has_more || payments.data.length !== 1 || payment.payment.type !== "payment_intent" ||
      !intent || payment.livemode !== invoice.livemode || payment.amount_paid !== invoice.amount_paid ||
      payment.currency !== "usd" || objectId(payment.invoice) !== invoice.id)
    throw new PlatformError(400, "Invoice payment requires reconciliation.");
  const { error } = await adminDb().rpc("brand_confirm_invoice", {
    p_order: order.id, p_invoice: invoice.id, p_subscription: sub, p_intent: intent, p_customer: customer,
    p_paid: net, p_start: new Date(line.period.start * 1000).toISOString(), p_end: new Date(line.period.end * 1000).toISOString(),
  });
  if (error) brandDbError(error);
  await completeBrandGrowth("brand_checkout_started", order.id, invoice.livemode);
}

async function isBusinessIntent(stripe: Stripe, intentId: string, live: boolean) {
  const intent = await stripe.paymentIntents.retrieve(intentId);
  if (intent.livemode !== live) return false;
  if (intent.metadata.app === brandApp) return true;
  // Stripe-generated subscription PaymentIntents do not inherit subscription metadata.
  // The invoice relation is available even if its fulfillment webhook hasn't arrived yet.
  const payments = await stripe.invoicePayments.list({
    payment: { type: "payment_intent", payment_intent: intentId },
    expand: ["data.invoice"], limit: 2,
  });
  return payments.data.some(({ invoice }) => typeof invoice !== "string" && !invoice.deleted && invoice.livemode === live &&
    invoice.parent?.subscription_details?.metadata?.app === brandApp);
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
    if (session.metadata?.app !== brandApp) return;
    if (session.mode === "subscription") {
      await bindSession(await checkoutOrder(session.metadata.order_id), session);
      return;
    }
    if (session.payment_status !== "paid") return;
    const data = await checkoutOrder(session.metadata.order_id);
    const items = await stripe.checkout.sessions.listLineItems(session.id, {
      limit: 2,
    });
    if (!validateBrandPayment(data, session, items))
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
  } else if (event.type === "invoice.paid") {
    await settleInvoice(stripe, event.data.object);
  } else if (event.type === "customer.subscription.deleted" || event.type === "customer.subscription.updated") {
    const subscription = event.data.object;
    if (subscription.metadata.app !== brandApp || !["canceled", "incomplete_expired"].includes(subscription.status)) return;
    const order = await checkoutOrder(subscription.metadata.order_id);
    await ensureSubscription(stripe, order, subscription.metadata, objectId(subscription.customer), subscription.id);
    const { error } = await adminDb().rpc("brand_end_subscription", { p_order: order.id, p_subscription: subscription.id });
    if (error) brandDbError(error);
  } else if (
    event.type === "charge.refunded" ||
    event.type === "charge.dispute.created" ||
    event.type === "charge.dispute.funds_withdrawn"
  ) {
    const intentId = objectId(event.data.object.payment_intent);
    if (!intentId) return;
    if (!await isBusinessIntent(stripe, intentId, live)) return;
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

import Stripe from "stripe";
import { adminDb, PlatformError } from "./server";
import { purchases, plans } from "./plans";

export function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (
    !key ||
    (key.includes("_live_") && process.env.STRIPE_LIVE_ENABLED !== "true")
  )
    throw new PlatformError(503, "Stripe checkout is awaiting configuration.");
  return new Stripe(key, { maxNetworkRetries: 2, timeout: 12000 });
}
export function objectId(value: string | { id: string } | null | undefined) {
  return typeof value === "string" ? value : (value?.id ?? null);
}
export async function customerFor(
  user: { id: string; email?: string },
  create: boolean,
) {
  const db = adminDb();
  const { data, error } = await db
    .from("profiles")
    .select("stripe_customer_id")
    .eq("user_id", user.id)
    .single();
  if (error)
    throw new PlatformError(503, "Your billing profile is unavailable.");
  if (data.stripe_customer_id || !create)
    return data.stripe_customer_id as string | null;
  const customer = await stripeClient().customers.create(
    { email: user.email, metadata: { app: "wearit", user_id: user.id } },
    { idempotencyKey: `wearit:customer:${user.id}` },
  );
  const update = await db
    .from("profiles")
    .update({ stripe_customer_id: customer.id })
    .eq("user_id", user.id)
    .is("stripe_customer_id", null);
  if (update.error)
    throw new PlatformError(503, "We could not save your billing profile.");
  return customer.id;
}
async function userForCustomer(customer: string | null) {
  if (!customer) return null;
  const { data, error } = await adminDb()
    .from("profiles")
    .select("user_id")
    .eq("stripe_customer_id", customer)
    .maybeSingle();
  if (error) throw error;
  return data?.user_id as string | undefined;
}
type BillingPayload = Record<string, string | number | null>;
async function subscriptionState(
  sub: Stripe.Subscription,
  created: number,
): Promise<BillingPayload | null> {
  if (sub.metadata.app !== "wearit") return null;
  const user = await userForCustomer(objectId(sub.customer));
  if (!user || user !== sub.metadata.user_id) return null;
  const item = sub.items.data[0];
  const plan = purchases().find(
    (p) => p.priceId === item?.price.id && p.recurring,
  );
  if (!plan) return null;
  return {
    op: "subscription",
    user,
    sub: sub.id,
    plan: plan.id,
    status: sub.status,
    cancelled: sub.ended_at,
    end: sub.cancel_at ?? item.current_period_end,
    eventTime: created,
  };
}
export async function handleBillingEvent(event: Stripe.Event, stripe: Stripe) {
  let payload: BillingPayload | null = null;
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      if (
        session.metadata?.app !== "wearit" ||
        session.mode !== "payment" ||
        session.payment_status !== "paid"
      )
        break;
      const user = await userForCustomer(objectId(session.customer));
      if (!user || user !== session.metadata.user_id) break;
      const items = await stripe.checkout.sessions.listLineItems(session.id, {
        limit: 2,
      });
      const first = items.data[0];
      const plan = purchases().find(
        (p) => p.priceId === first?.price?.id && !p.recurring,
      );
      if (
        !plan ||
        plan.id !== session.metadata.plan ||
        items.data.length !== 1 ||
        first.quantity !== 1 ||
        !session.amount_total ||
        session.currency !== "usd"
      )
        break;
      payload = {
        op: "purchase",
        user,
        id: session.id,
        intent: objectId(session.payment_intent),
        amount: session.amount_total,
        plan: plan.id,
        search: plan.search,
        tryon: plan.tryon,
        start: session.created,
      };
      break;
    }
    case "invoice.paid":
    case "invoice.payment_failed": {
      const invoice = event.data.object;
      const subId = objectId(
        invoice.parent?.subscription_details?.subscription,
      );
      if (
        !subId ||
        invoice.parent?.subscription_details?.metadata?.app !== "wearit"
      )
        break;
      const user = await userForCustomer(objectId(invoice.customer));
      if (
        !user ||
        user !== invoice.parent.subscription_details.metadata.user_id
      )
        break;
      if (event.type === "invoice.payment_failed") {
        payload = await subscriptionState(
          await stripe.subscriptions.retrieve(subId),
          event.created,
        );
        break;
      }
      if (
        invoice.status !== "paid" ||
        invoice.amount_paid <= 0 ||
        invoice.currency !== "usd" ||
        !["subscription_create", "subscription_cycle"].includes(
          invoice.billing_reason || "",
        )
      )
        break;
      const line = invoice.lines.data.find(
        (line) =>
          !line.parent?.subscription_item_details?.proration &&
          !!line.pricing?.price_details,
      );
      const plan = purchases().find(
        (p) =>
          p.priceId === objectId(line?.pricing?.price_details?.price) &&
          p.recurring,
      );
      if (!line || !plan || line.quantity !== 1) break;
      const payments = await stripe.invoicePayments.list({
        invoice: invoice.id,
        status: "paid",
        limit: 2,
      });
      if (
        payments.data.length !== 1 ||
        payments.data[0].payment.type !== "payment_intent"
      )
        throw new Error("Invoice requires payment reconciliation");
      payload = {
        op: "purchase",
        user,
        id: invoice.id,
        sub: subId,
        intent: objectId(payments.data[0].payment.payment_intent),
        amount: invoice.amount_paid,
        plan: plan.id,
        search: plan.search,
        tryon: plan.tryon,
        start: line.period.start,
        end: line.period.end,
      };
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object;
      if (sub.metadata.app !== "wearit") break;
      payload = await subscriptionState(
        event.type === "customer.subscription.deleted"
          ? sub
          : await stripe.subscriptions.retrieve(sub.id),
        event.created,
      );
      break;
    }
    case "charge.refunded": {
      const charge = event.data.object,
        intent = objectId(charge.payment_intent);
      const user = await userForCustomer(objectId(charge.customer));
      if (intent && charge.currency === "usd") {
        if (!user) {
          const known = await adminDb()
            .from("payment_fulfillments")
            .select("id")
            .eq("payment_intent", intent)
            .maybeSingle();
          if (known.error) throw known.error;
          if (!known.data) break;
        }
        payload = {
          op: "refund",
          user: user ?? null,
          intent,
          amount: charge.amount_refunded,
        };
      }
      break;
    }
  }
  if (payload) {
    const { error } = await adminDb().rpc("wearit_billing_event", {
      p_event: event.id,
      p_type: event.type,
      p_data: payload,
      p_free: plans[0].search,
    });
    if (error) throw error;
  }
}

import type Stripe from "stripe";
import { adminDb, PlatformError } from "../platform/server";
import { objectId } from "../platform/billing";

export const passApp = "wearbrief_look_pass";
export const passCents = 700;
export function paidDetails(session: Stripe.Checkout.Session) {
  const m = session.metadata;
  if (
    m?.app !== passApp ||
    session.mode !== "payment" ||
    session.payment_status !== "paid"
  )
    return null;
  const customer = objectId(session.customer),
    payment = objectId(session.payment_intent);
  if (
    !customer ||
    !payment ||
    !m.user_id ||
    !m.pass_id ||
    session.client_reference_id !== m.user_id ||
    session.currency !== "usd" ||
    session.amount_subtotal !== passCents ||
    session.amount_total !==
      passCents + (session.total_details?.amount_tax ?? 0)
  )
    throw new PlatformError(400, "Look Pass checkout mismatch.");
  return { customer, payment, user: m.user_id, id: m.pass_id };
}
// An atomic pending -> paid transition never resets previews on replay.
export async function handleLookPayment(event: Stripe.Event) {
  if (event.type === "charge.refunded") {
    const charge = event.data.object;
    const intent = objectId(charge.payment_intent);
    if (charge.metadata?.app === passApp) {
      if (!intent || !charge.refunded) return true;
      const { error } = await adminDb()
        .from("outfit_passes")
        .update({ status: "refunded" })
        .eq("id", charge.metadata.pass_id)
        .eq("live", event.livemode)
        .eq("customer", objectId(charge.customer))
        .eq("user_id", charge.metadata.user_id);
      if (error) throw error;
      return true;
    }
  }
  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.async_payment_succeeded"
  )
    return false;
  const session = event.data.object;
  if (session.metadata?.app !== passApp) return false;
  const paid = paidDetails(session);
  if (!paid) return true;
  const { error, data } = await adminDb()
    .from("outfit_passes")
    .update({
      status: "paid",
      payment_id: paid.payment,
      paid_at: new Date(event.created * 1000).toISOString(),
    })
    .eq("id", paid.id)
    .eq("user_id", paid.user)
    .eq("live", event.livemode)
    .eq("customer", paid.customer)
    .eq("session_id", session.id)
    .eq("status", "pending")
    .select("id");
  if (error) throw error;
  if (!data?.length) {
    const previous = await adminDb()
      .from("outfit_passes")
      .select("status,payment_id")
      .eq("id", paid.id)
      .eq("session_id", session.id)
      .eq("user_id", paid.user)
      .maybeSingle();
    if (
      previous.error ||
      !previous.data ||
      previous.data.status === "pending" ||
      (previous.data.status === "paid" &&
        previous.data.payment_id !== paid.payment)
    )
      throw new PlatformError(409, "Pass order pending confirmation.");
  }
  return true;
}

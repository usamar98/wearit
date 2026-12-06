import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { adminDb } from "@/lib/platform/server";
import { growthEnabled } from "./events";
const id =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function growthIdentity() {
  const jar = await cookies(),
    signals = await headers();
  const visitor = jar.get("wearit_visitor")?.value,
    session = jar.get("wearit_session")?.value;
  if (
    !growthEnabled ||
    signals.get("sec-gpc") === "1" ||
    signals.get("dnt") === "1" ||
    jar.get("wearit_measure")?.value !== "yes" ||
    !visitor ||
    !id.test(visitor) ||
    !session ||
    !id.test(session)
  )
    return null;
  return { visitor, session };
}
export async function memberGrowth(
  name: "registration" | "checkout_started",
  user: string,
  key: string,
) {
  try {
    const identity = await growthIdentity();
    if (!identity) return;
    const db = adminDb();
    if (name === "registration") {
      const source = (await cookies()).get("wearit_referral")?.value;
      const { data, error } = await db.rpc("wearit_growth_register", {
        p_visitor: identity.visitor,
        p_user: user,
        p_source:
          source && /^[a-zA-Z0-9_-]{1,80}$/.test(source) ? source : null,
      });
      if (error || !data) return;
    }
    const hash = createHash("sha256")
      .update(name + "/" + key)
      .digest("hex");
    const { data } = await db.rpc("wearit_growth_event", {
      p_visitor: identity.visitor,
      p_session: identity.session,
      p_name: name,
      p_key: hash,
      p_page: null,
      p_cluster: null,
      p_channel: "direct",
    });
    if (data === true) await sendGA(identity.visitor, name);
  } catch {
    /* Measurement must never interrupt authentication or checkout. */
  }
}
export async function sendGA(
  visitor: string,
  name: string,
  page?: string | null,
) {
  const id = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
    secret = process.env.GA_API_SECRET;
  if (!id?.match(/^G-[A-Z0-9]+$/) || !secret || !growthEnabled) return;
  const url = new URL("https://www.google-analytics.com/mp/collect");
  url.searchParams.set("measurement_id", id);
  url.searchParams.set("api_secret", secret);
  const clientId = createHash("sha256")
    .update("wearit-ga/" + visitor)
    .digest("hex")
    .slice(0, 32);
  await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      consent: { ad_user_data: "DENIED", ad_personalization: "DENIED" },
      events: [
        {
          name,
          params: {
            ...(page ? { public_page: page } : {}),
            engagement_time_msec: 1,
          },
        },
      ],
    }),
    signal: AbortSignal.timeout(1600),
  }).catch(() => {});
}

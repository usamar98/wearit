import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminDb } from "@/lib/platform/server";
import { sameOrigin } from "@/lib/platform/origin";
import { browserEvents, channels } from "@/lib/growth/events";
import { growthIdentity, sendGA } from "@/lib/growth/server";
import { publicPages } from "@/lib/seo/registry";
import { keywordCluster } from "@/lib/seo/clusters";

const event = z
  .object({
    name: z.enum(browserEvents),
    key: z.string().regex(/^[0-9a-f]{64}$/),
    page: z.string().max(120).nullable(),
    channel: z.enum(channels),
  })
  .strict();
const reply = (status: number) =>
  new NextResponse(null, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return reply(403);
  const identity = await growthIdentity();
  if (!identity) return reply(204);
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 1024
  )
    return reply(400);
  const raw = await req.text();
  if (raw.length > 1024) return reply(400);
  let payload;
  try {
    payload = event.parse(JSON.parse(raw));
  } catch {
    return reply(400);
  }
  const { name, page, channel, key } = payload;
  const entry = page ? publicPages.get(page) : undefined;
  if ((page && !entry) || (name === "landing_visit" && !entry))
    return reply(400);
  try {
    const { data, error } = await adminDb().rpc("wearit_growth_event", {
      p_visitor: identity.visitor,
      p_session: identity.session,
      p_name: name,
      p_key: key,
      p_page: page,
      p_cluster: page ? keywordCluster(page) : null,
      p_channel: channel,
    });
    if (error) return reply(503);
    if (data === true) await sendGA(identity.visitor, name, page);
    return reply(204);
  } catch {
    return reply(503);
  }
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return reply(403);
  const visitor = z.uuid().safeParse(req.cookies.get("wearit_visitor")?.value);
  if (visitor.success) {
    try {
      const { error } = await adminDb()
        .from("growth_visitors")
        .delete()
        .eq("id", visitor.data);
      if (error) return reply(503);
    } catch {
      return reply(503);
    }
  }
  const response = reply(204);
  response.cookies.delete("wearit_referral");
  return response;
}

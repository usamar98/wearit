import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adminDb } from "@/lib/platform/server";
import { sameOrigin } from "@/lib/platform/origin";
import { browserEvents, channels } from "@/lib/growth/events";
import { growthIdentity, sendGA } from "@/lib/growth/server";
import { publicPages } from "@/lib/seo/registry";
import { keywordCluster } from "@/lib/seo/clusters";
import { brandPublicPaths,brandResource } from "@/lib/brands/marketing";
const label=z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).nullable();

const event = z
  .object({
    name: z.enum(browserEvents),
    key: z.string().regex(/^[0-9a-f]{64}$/),
    page: z.string().max(120).nullable(),
    channel: z.enum(channels),
    attribution:z.object({source:label,medium:label,campaign:label,referral:label}).strict().optional(),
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
  const brandPage=Boolean(page&&brandPublicPaths.includes(page));
  const entry = page ? (publicPages.get(page) || brandPage) : undefined;
  if ((page && !entry) || (name === "landing_visit" && !entry))
    return reply(400);
  try {
    if(name==="brand_campaign_exported"){
      const saved=await adminDb().rpc("brand_record_growth",{p_visitor:identity.visitor,p_session:identity.session,p_name:name,p_context:key});
      if(saved.error) return reply(503);
      if(saved.data===true) await sendGA(identity.visitor,name);
      return reply(204);
    }
    const { data, error } = await adminDb().rpc("wearit_growth_event", {
      p_visitor: identity.visitor,
      p_session: identity.session,
      p_name: name,
      p_key: key,
      p_page: page,
      p_cluster: page ? (brandPage?"Brands · "+(brandResource(page)?.category??"Studio"):keywordCluster(page)) : null,
      p_channel: channel,
    });
    if (error) return reply(503);
    const a=payload.attribution;
    if(brandPage && name==="landing_visit" && a && Object.values(a).some(Boolean))
      await adminDb().rpc("brand_record_source",{p_visitor:identity.visitor,p_session:identity.session,p_source:a.source,p_medium:a.medium,p_campaign:a.campaign,p_ref:a.referral});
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

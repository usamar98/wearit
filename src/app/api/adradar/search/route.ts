import { z } from "zod";
import { sameOrigin } from "@/lib/platform/origin";
import { readRadarJson } from "@/lib/brands/radar-provider";
import { publicMarkets, type PublicMarket } from "@/lib/brands/public-radar";
import { searchPublicAds, SearchThrottled, AdSourcesUnavailable } from "@/lib/brands/public-ad-search";

const input = z.object({
  query: z.string().trim().min(1).max(100).transform(value => value.replace(/\s+/g, " ")),
  country: z.custom<PublicMarket>(value => typeof value === "string" && Object.hasOwn(publicMarkets, value)),
});
const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site" || (request.headers.has("origin") && !sameOrigin(request))) {
    return Response.json({ error: "Submit your search on WearBrief." }, { status: 403, headers });
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return Response.json({ error: "Send your keyword and country as JSON." }, { status: 415, headers });
  }
  const body = await readRadarJson(request, 2048).catch(() => null);
  const data = input.safeParse(body);
  if (!data.success) {
    return Response.json({ error: "Enter a keyword of up to 100 characters and select a supported country." }, { status: 400, headers });
  }
  try {
    return Response.json(await searchPublicAds(data.data.query, data.data.country), { headers });
  } catch (error) {
    if (error instanceof SearchThrottled) {
      return Response.json({ error: "AdRadar is receiving many searches. Please try again in a minute." }, { status: 429, headers: { ...headers, "Retry-After": "60" } });
    }
    if (error instanceof AdSourcesUnavailable) {
      return Response.json({ error: "The live ad libraries are temporarily unavailable. Please try again." }, { status: 503, headers });
    }
    return Response.json({ error: "WearBrief could not complete this ad search. Please try again." }, { status: 500, headers });
  }
}

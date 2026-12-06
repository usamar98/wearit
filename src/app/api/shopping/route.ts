import { z } from "zod";
import {
  adminDb,
  requireUser,
  errorResponse,
  verifyOrigin,
} from "@/lib/platform/server";
import {
  getSearch,
  ReleasedSearchError,
  startSearch,
} from "@/lib/shopping/jobs";
import { readInspiration, readForm } from "@/lib/shopping/image";
import { ShoppingError } from "@/lib/shopping/providers";

export const maxDuration = 60;
const schema = z.object({
  key: z.string().uuid(),
  mode: z.enum(["text", "image", "compare"]),
  market: z.enum(["US", "GB", "CA", "AU"]),
  query: z.string().trim().max(300).default(""),
  exact: z.boolean().default(false),
  offerId: z.string().uuid().nullable().default(null),
});
export function GET(req: Request) {
  return respond(async () => {
    const user = await requireUser();
    const id = new URL(req.url).searchParams.get("id");
    if (id) return getSearch(user.id, z.string().uuid().parse(id));
    const { data, error } = await adminDb()
      .from("search_history")
      .select("id,label,status,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30);
    if (error)
      throw new ShoppingError("Search history could not be loaded.", 503);
    return { history: data };
  });
}
async function respond(fn: () => Promise<unknown>) {
  try {
    return Response.json(await fn(), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    if (e instanceof ReleasedSearchError)
      return Response.json(
        { error: e.message, retryWithNewKey: true },
        { status: e.status },
      );
    if (e instanceof ShoppingError)
      return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof z.ZodError)
      return Response.json(
        { error: "Check your search details and try again." },
        { status: 400 },
      );
    return errorResponse(e);
  }
}
export function POST(req: Request) {
  return respond(async () => {
    verifyOrigin(req);
    const user = await requireUser();
    const form = await readForm(req);
    const input = schema.parse({
      key: form.get("key"),
      mode: form.get("mode"),
      market: form.get("market"),
      query: form.get("query") ?? "",
      exact: form.get("exact") === "true",
      offerId: form.get("offerId") || null,
    });
    if (input.mode === "text" && input.query.length < 2)
      throw new ShoppingError("Enter at least two characters.");
    if (input.mode === "compare" && !input.offerId)
      throw new ShoppingError("Choose an offer to compare.");
    if (input.mode !== "compare" && input.offerId)
      throw new ShoppingError("Unexpected product reference.");
    if (input.mode === "image" && form.get("consent") !== "yes")
      throw new ShoppingError(
        "Permission to process this screenshot is required.",
      );
    const image =
      input.mode === "image"
        ? await readInspiration(form.get("image"))
        : undefined;
    return startSearch(user.id, { ...input, image });
  });
}

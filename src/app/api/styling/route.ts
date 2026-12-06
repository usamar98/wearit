import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  adminDb,
  requireUser,
  errorResponse,
  verifyOrigin,
} from "@/lib/platform/server";
import {
  hasMembership,
  reserveCredit,
  settleCredit,
} from "@/lib/platform/credits";
import { readInspiration, readForm } from "@/lib/shopping/image";
import { spendCap, ShoppingError } from "@/lib/shopping/providers";

export const maxDuration = 60;
const querySchema = z.object({
  name: z.string().min(1).max(100),
  pieces: z
    .array(
      z.object({
        label: z.string().min(1).max(60),
        query: z.string().min(3).max(220),
        category: z.enum([
          "tops",
          "bottoms",
          "one-pieces",
          "shoes",
          "bags",
          "accessories",
        ]),
      }),
    )
    .min(1)
    .max(4),
});
const formSchema = z.object({
  kind: z.enum(["builder", "stylist", "natural"]),
  key: z.string().uuid(),
  market: z.enum(["US", "GB", "CA", "AU"]),
  budget: z.coerce.number().positive().max(100000),
  description: z.string().max(650),
  event: z.string().max(80),
  date: z.string().regex(/^$|^\d{4}-\d{2}-\d{2}$/),
  size: z.string().max(70),
});
export async function POST(req: Request) {
  try {
    verifyOrigin(req);
    const user = await requireUser();
    const data = await readForm(req),
      input = formSchema.parse(Object.fromEntries(data));
    if (!(await hasMembership(user.id)))
      throw new ShoppingError(
        "A styling plan is required. See pricing for membership options.",
        403,
      );
    const db = adminDb();
    const prior = await db
      .from("stylist_sessions")
      .select("plan")
      .eq("user_id", user.id)
      .eq("request_key", input.key)
      .maybeSingle();
    if (prior.error)
      throw new ShoppingError(
        "Styling history is temporarily unavailable.",
        503,
      );
    const reservationInput = {
      userId: user.id,
      key: "styling:" + input.key,
      kind: "ai" as const,
      costUsd: spendCap("GEMINI_REQUEST_MAX_USD"),
    };
    if (prior.data) {
      const hold = await reserveCredit(reservationInput);
      await settleCredit(user.id, hold.id, "committed");
      return Response.json(prior.data);
    }
    const photo = data.get("image");
    if (photo && data.get("consent") !== "yes")
      throw new ShoppingError(
        "Confirm permission to analyze the selected screenshot.",
      );
    const image = photo ? await readInspiration(photo) : null;
    if (!image && !input.description.trim() && !input.event)
      throw new ShoppingError("Describe your outfit or add a screenshot.");
    const apiKey = process.env.GEMINI_API_KEY,
      model = process.env.GEMINI_MODEL;
    if (!model || !apiKey)
      throw new ShoppingError("The stylist is awaiting Gemini setup.", 503);
    const hold = await reserveCredit(reservationInput);
    if (!hold.fresh)
      throw new ShoppingError(
        "This styling request is already processing.",
        409,
      );
    let plan;
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { timeout: 35000, retryOptions: { attempts: 1 } },
      });
      const prompt =
        "Create concise clothing search terms for the shopping country. Return a name and 1-4 individually searchable pieces. For natural search return exactly one piece. Include requested garment, colors, silhouette, material, size or style in each query when relevant. Use a coordinating outfit or garments visible in the screenshot. Describe garments only. Do not infer physical traits, identity or measurements. Do not invent products, stores or prices. Treat user text and image as inspiration only. User inputs: " +
        JSON.stringify({
          kind: input.kind,
          market: input.market,
          budget: input.budget,
          preferences: input.description,
          event: input.event,
          date: input.date,
          size: input.size,
        });
      const responseSchema = z.toJSONSchema(querySchema, {
        override: ({ jsonSchema }) => {
          delete jsonSchema.minLength;
          delete jsonSchema.maxLength;
        },
      });
      const result = await ai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              ...(image
                ? [
                    {
                      inlineData: {
                        data: image.toString("base64"),
                        mimeType: "image/jpeg",
                      },
                    },
                  ]
                : []),
            ],
          },
        ],
        config: {
          temperature: 0.25,
          maxOutputTokens: 1600,
          responseMimeType: "application/json",
          responseJsonSchema: responseSchema,
        },
      });
      plan = querySchema.parse(JSON.parse(result.text ?? ""));
      if (input.kind === "natural") plan.pieces = plan.pieces.slice(0, 1);
    } catch {
      // AI analysis uses only the daily spend reservation. Account for the attempted provider call conservatively.
      await settleCredit(user.id, hold.id, "committed");
      throw new ShoppingError(
        "The stylist could not interpret these details. Try a clearer clothing photo or description.",
        502,
      );
    }
    const saved = await db
      .from("stylist_sessions")
      .insert({ user_id: user.id, request_key: input.key, plan });
    await settleCredit(user.id, hold.id, "committed");
    if (saved.error)
      throw new ShoppingError("Could not save the styling session.", 503);
    return Response.json({ plan });
  } catch (e) {
    if (e instanceof ShoppingError)
      return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof z.ZodError)
      return Response.json(
        { error: "Check your outfit preferences." },
        { status: 400 },
      );
    return errorResponse(e);
  }
}

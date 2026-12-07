import { z } from "zod";
import type { Brief, Product } from "./content";
export const copyDirection = z
  .object({
    opening: z.enum(["introduce", "detail", "question"]),
    angle: z.enum(["silhouette", "color", "detail"]),
    close: z.enum(["portrait", "detail"]),
  })
  .strict();
export function campaignCopy(
  product: Product,
  brief: Brief,
  choice: z.infer<typeof copyDirection>,
) {
  const name = product.name,
    opening =
      choice.opening === "introduce"
        ? "Meet " + name
        : choice.opening === "detail"
          ? name + ", in detail"
          : "How would you style " + name + "?";
  const subject =
    choice.angle === "color" && product.colors
      ? product.colors
      : choice.angle === "detail" && product.materials
        ? product.materials
        : product.category;
  const caption = [subject, brief.price, brief.offer]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 1400);
  return {
    title: opening.slice(0, 160),
    caption,
    cta: brief.cta,
    copy: [opening, product.description, caption, brief.cta]
      .filter(Boolean)
      .join("\n")
      .slice(0, 1400),
    hooks: (
      "A closer look at " +
      name +
      "\nHow would you style " +
      name +
      "?"
    ).slice(0, 1400),
    script: (
      "0–2s: Open on " +
      name +
      ".\n2–4s: Show " +
      (choice.close === "detail"
        ? "a close-up of a verified garment detail"
        : "the full silhouette") +
      ".\n4–5s: " +
      brief.cta
    ).slice(0, 1400),
    variations:
      "Compare the full silhouette with a garment detail as the first frame. Keep the offer and audience fixed.",
  };
}

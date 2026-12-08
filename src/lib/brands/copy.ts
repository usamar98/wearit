import { z } from "zod";
import type { Brief, Product } from "./content";
export const copyDirection = z
  .object({
    opening: z.enum(["introduce", "detail", "question"]),
    angle: z.enum(["silhouette", "color", "detail"]),
    close: z.enum(["portrait", "detail"]),
  })
  .strict();

const evidence = z.enum(["materials", "colors", "details", "category", "description"]);
const copyPlan = z.object({
  angle: copyDirection.shape.angle,
  close: copyDirection.shape.close,
  lead: evidence,
  support: evidence,
}).strict();
export const campaignDirections = z.object({
  introduction: copyPlan,
  detail: copyPlan,
  question: copyPlan,
}).strict();

type Direction = z.infer<typeof copyDirection>;
type Fact = z.infer<typeof evidence>;
type Choice = Direction & { lead?: Fact; support?: Fact };
export type CopyOption = ReturnType<typeof campaignCopy>;

export function initialCopyDirection(product: Product, brief: Brief): Direction {
  const detail = Boolean(product.details || product.materials);
  const launch = brief.objective === "New collection launch" || brief.objective === "Product announcement";
  return {
    opening: launch ? "introduce" : detail ? "detail" : "introduce",
    angle: detail ? "detail" : product.colors ? "color" : "silhouette",
    close: brief.platform === "TikTok" || brief.format === "Stories & Reels" ? "portrait" : "detail",
  };
}

export function campaignCopy(
  product: Product,
  brief: Brief,
  choice: Choice,
) {
  const { name } = product;
  const priorities: Fact[] = choice.angle === "color"
    ? ["colors", "details", "materials", "description", "category"]
    : choice.angle === "detail"
      ? ["details", "materials", "colors", "description", "category"]
      : ["category", "description", "details", "materials", "colors"];
  const facts = [...new Set([choice.lead, choice.support, ...priorities]
    .map(key => key ? product[key]?.trim() : "").filter((s): s is string => Boolean(s) && s !== name))];
  const [lead, support] = facts;
  const shortLead = lead && lead.length <= 72 ? lead : undefined;
  const question = `How would you style ${/^(the|a|an)\b/i.test(name) ? name : "the " + name}?`;
  const title = choice.opening === "question" ? question
    : choice.opening === "detail" ? (shortLead ? `${name} · ${shortLead}` : `${name}, up close`)
    : name;
  const caption = facts.slice(0, 2).join(" · ").slice(0, 280);
  const offer = [brief.price, brief.offer].filter(Boolean).join(" · ");
  const fullShot = `Show the complete silhouette of “${name}” and keep its edges inside the frame`;
  const closeShot = lead ? `Cut to a close-up illustrating the catalog detail “${lead.slice(0, 100)}”`
    : "Cut to a close-up of a visible detail in the approved photograph";
  const openOnDetail = choice.opening === "detail" || choice.close === "portrait";
  const metric = brief.objective === "Brand awareness" ? "reach at the same budget"
    : brief.objective === "Social media content" ? "saves per impression" : "product-page visits per impression";
  const compact = brief.platform === "TikTok" || brief.format === "Stories & Reels";
  const productLine = product.description.trim() || caption;
  const detailLine = product.details.trim() || product.materials.trim() || lead;
  const stylingLine = product.colors.trim()
    ? `Start with the palette · ${product.colors.trim()}.`
    : `Start with the silhouette of ${name}.`;
  let lines: (string | undefined)[];
  switch (choice.opening) {
    case "detail":
      lines = [title, detailLine, compact ? support : productLine];
      break;
    case "question":
      lines = [question, stylingLine, compact ? support : productLine];
      break;
    case "introduce":
      lines = [name, compact ? lead : productLine, caption];
      break;
  }
  const separator = compact ? "\n" : "\n\n";
  const closing = [offer, brief.cta].filter(Boolean).join(separator);
  const body = [...new Set(lines.filter(Boolean))]
    .join(separator).slice(0, 1400 - closing.length - separator.length).trimEnd();
  return {
    title: title.slice(0, 160),
    caption,
    cta: brief.cta,
    copy: [body, closing].filter(Boolean).join(separator),
    hooks: [name, shortLead ? `${name}, up close · ${shortLead}` : `A closer look at ${name}`, question].join("\n"),
    script: [
      `0–2s · ${openOnDetail ? closeShot : fullShot}.`,
      `2–4s · ${openOnDetail ? fullShot : closeShot}.`,
      `4–5s · Hold the final frame for “${brief.cta}”${offer ? ` and the confirmed offer “${offer}”` : ""}.`,
    ].join("\n"),
    variations: `On ${brief.platform}, test the full silhouette against ${shortLead ? `a detail frame featuring “${shortLead}”` : "a tight detail frame"}. Keep the copy, audience and spend fixed. Compare ${metric}.`,
  };
}

export function copyOptions(product: Product, brief: Brief, plans: z.infer<typeof campaignDirections>) {
  return [
    { label: "Product introduction", ...campaignCopy(product, brief, { ...plans.introduction, opening: "introduce" }) },
    { label: "Detail study", ...campaignCopy(product, brief, { ...plans.detail, opening: "detail" }) },
    { label: "Styling question", ...campaignCopy(product, brief, { ...plans.question, opening: "question" }) },
  ];
}

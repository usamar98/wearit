"use client";
import dynamic from "next/dynamic";
import BrandEditor from "./BrandEditor";
import {
  defaultBrief,
  defaultKit,
  designSchema,
  firstDesign,
  productSchema,
} from "@/lib/brands/content";
const brief = {
  ...defaultBrief,
  objective: "New collection launch" as const,
  style: "Street editorial",
  cta: "Explore the edit",
};
const design = firstDesign(
  { ...defaultKit, name: "Studio Vale" },
  {
    ...productSchema.parse({
      name: "The off-duty edit",
      category: "Winter collection",
      description: "A study in layered silhouettes.",
    }),
    id: "demo",
  },
  brief,
);
design.cards[0].photo = "demo-editorial";
function RestoredDemo() {
  let saved = design;
  try {
    const parsed = designSchema.safeParse(
      JSON.parse(sessionStorage.getItem("wearit-brand-demo-v1") || "null"),
    );
    if (parsed.success) saved = parsed.data;
  } catch {
    /* Private browsing can disable storage. */
  }
  return (
    <BrandEditor
      initial={saved}
      brief={brief}
      name="Studio Vale · Sample campaign"
    />
  );
}
export default dynamic(() => Promise.resolve(RestoredDemo), {
  ssr: false,
  loading: () => <p>Loading the sample canvas…</p>,
});

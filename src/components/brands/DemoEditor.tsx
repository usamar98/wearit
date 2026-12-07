"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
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
const examples = {
  street: { label: "The off-duty edit", image: "demo-editorial", template: 0 },
  winter: { label: "The winter edition", image: "demo-winter", template: 10 },
  evening: { label: "The evening edit", image: "demo-party", template: 14 },
} as const;
export type ExampleId = keyof typeof examples;
function RestoredDemo({ example = "street" }: { example?: ExampleId }) {
  const [notice, setNotice] = useState("");
  const preset = examples[example];
  const sampleKey =
    example === "street"
      ? "wearit-brand-demo-v1"
      : "wearit-brand-demo-v1-" + example;
  let saved = {
    ...design,
    template: preset.template,
    cards: [{ ...design.cards[0], photo: preset.image, title: preset.label }],
  } as typeof design;
  try {
    const parsed = designSchema.safeParse(
      JSON.parse(sessionStorage.getItem(sampleKey) || "null"),
    );
    if (parsed.success) saved = parsed.data;
  } catch {
    /* Private browsing can disable storage. */
  }
  return (
    <>
      <nav aria-label="Sample campaigns" className="brand-toolbar">
        {(Object.keys(examples) as ExampleId[]).map((key) => (
          <a
            key={key}
            href={"/brands/demo?example=" + key}
            aria-current={key === example ? "page" : undefined}
          >
            {examples[key].label}
          </a>
        ))}
        <button
          onClick={async () => {
            const url = new URL("/brands/demo", location.origin);
            url.searchParams.set("example", example);
            try {
              await navigator.clipboard.writeText(url.href);
              setNotice(
                "Example link copied. Your edits stay in this browser.",
              );
            } catch {
              setNotice(url.href);
            }
          }}
        >
          Copy public example link
        </button>
      </nav>
      <p role="status">{notice}</p>
      <BrandEditor
        sampleKey={sampleKey}
        initial={saved}
        brief={brief}
        name="Studio Vale · Sample campaign"
      />
    </>
  );
}
export default dynamic(() => Promise.resolve(RestoredDemo), {
  ssr: false,
  loading: () => <p>Loading the sample canvas…</p>,
});

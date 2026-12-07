"use client";
import { useState } from "react";
import type { BrandTool } from "@/lib/brands/marketing";
import { trackGrowth } from "@/lib/growth/client";
import styles from "./BrandResources.module.css";

const checklist = [
  "Product name, SKU, price and offer dates match the listing",
  "Rights to the model, photography, graphics and audio are recorded",
  "Color, print, logo and garment construction match the source",
  "Mobile crop, text size and contrast are approved",
  "Destination links point to the correct product or collection",
  "Final output files and their approved revision are saved",
];
const sizes = {
  Portrait: [1080, 1350, "4:5"],
  Square: [1080, 1080, "1:1"],
  Vertical: [1080, 1920, "9:16"],
  Landscape: [1920, 1080, "16:9"],
} as const;
const money = (v: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    v,
  );
function numeric(data: FormData, key: string) {
  return Number(data.get(key));
}
export function BrandResourceTool({ tool }: { tool: BrandTool }) {
  const [result, setResult] = useState(""),
    [checked, setChecked] = useState<number[]>([]),
    [shape, setShape] = useState<keyof typeof sizes>("Portrait"),
    [copied, setCopied] = useState(false);
  function publish(text: string) {
    setResult(text);
    setCopied(false);
    trackGrowth("tool_result");
  }
  if (tool === "aspect") {
    const [w, h, ratio] = sizes[shape];
    return (
      <section className={styles.tool}>
        <h2>Canvas size</h2>
        <label>
          Layout{" "}
          <select
            value={shape}
            onChange={(e) => {
              setShape(e.target.value as keyof typeof sizes);
              trackGrowth("tool_result");
            }}
          >
            {Object.keys(sizes).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <div
          className={styles.canvas}
          style={{ aspectRatio: w + "/" + h, maxWidth: h > w ? 135 : 220 }}
          aria-hidden="true"
        >
          {ratio}
        </div>
        <output>
          {w} × {h} pixels · {ratio} aspect ratio
        </output>
      </section>
    );
  }
  if (tool === "checklist")
    return (
      <section className={styles.tool}>
        <h2>Launch review</h2>
        {checklist.map((item, i) => (
          <label className={styles.check} key={item}>
            <input
              type="checkbox"
              checked={checked.includes(i)}
              onChange={(e) => {
                setChecked(
                  e.target.checked
                    ? [...checked, i]
                    : checked.filter((x) => x !== i),
                );
                if (e.target.checked && checked.length === checklist.length - 1)
                  trackGrowth("tool_result");
              }}
            />
            {item}
          </label>
        ))}
        <output>
          {checked.length} of {checklist.length} checks complete
        </output>
      </section>
    );
  const field = (
    name: string,
    label: string,
    initial: number,
    min = 0,
    max = 10000000,
    step = "0.01",
  ) => (
    <label>
      {label}
      <input
        name={name}
        defaultValue={initial}
        type="number"
        required
        min={min}
        max={max}
        step={step}
      />
    </label>
  );
  return (
    <section className={styles.tool}>
      <h2>
        {tool === "brief"
          ? "Draft your brief"
          : tool === "budget"
            ? "Allocate your campaign budget"
            : "Estimate your shoot"}
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          if (tool === "brief") {
            const get = (key: string) => String(data.get(key) ?? "").trim();
            if (
              ["product", "audience", "proof", "action"].some(
                (key) => !get(key),
              )
            ) {
              setResult("Complete each field to create a brief.");
              return;
            }
            publish(
              [
                "Product — " + get("product"),
                "Audience — " + get("audience"),
                "Objective — " + get("action"),
                "Proof to show — " + get("proof"),
                "Opening frame — Show " +
                  get("product") +
                  " clearly in a setting relevant to " +
                  get("audience") +
                  ".",
                "Detail frame — Make this feature visible: " +
                  get("proof") +
                  ".",
                "Final frame — Invite the viewer to " + get("action") + ".",
                "Approval — Compare the garment, offer and destination with the actual listing.",
              ].join("\n"),
            );
          } else if (tool === "photography") {
            const images = numeric(data, "products") * numeric(data, "photos"),
              total =
                numeric(data, "fixed") + images * numeric(data, "retouch");
            publish(
              images +
                " approved images · " +
                money(total) +
                " estimated total · " +
                money(total / images) +
                " per approved image.",
            );
          } else {
            const total = numeric(data, "budget"),
              reserve = (total * numeric(data, "reserve")) / 100,
              media = total - reserve - numeric(data, "production");
            publish(
              media < 0
                ? "Production and contingency exceed the total by " +
                    money(-media) +
                    ". Reduce a cost or increase the budget."
                : money(reserve) +
                    " held in contingency · " +
                    money(media) +
                    " available for distribution · " +
                    money(media / numeric(data, "variants")) +
                    " per variation.",
            );
          }
        }}
      >
        {tool === "brief" ? (
          <>
            {[
              ["product", "Product", "Linen travel shirt"],
              [
                "audience",
                "Audience",
                "Shoppers building a summer travel capsule",
              ],
              [
                "proof",
                "Verifiable product detail",
                "Close view of the linen weave",
              ],
              ["action", "Customer action", "view the new linen collection"],
            ].map(([name, label, placeholder]) => (
              <label key={name}>
                {label}
                <input
                  name={name}
                  required
                  maxLength={220}
                  placeholder={placeholder}
                />
              </label>
            ))}
          </>
        ) : tool === "photography" ? (
          <>
            {field("fixed", "Fixed shoot cost (USD)", 600)}
            {field("products", "Products", 10, 1, 100000, "1")}
            {field("photos", "Approved images per product", 2, 1, 10000, "1")}
            {field("retouch", "Retouching per image (USD)", 15)}
          </>
        ) : (
          <>
            {field("budget", "Total campaign budget (USD)", 1000)}
            {field("production", "Planned production spend (USD)", 300)}
            {field("reserve", "Contingency (%)", 10, 0, 100)}
            {field("variants", "Creative variations", 3, 1, 100000, "1")}
          </>
        )}
        <button className="button" type="submit">
          {tool === "brief" ? "Create brief" : "Calculate"}
        </button>
      </form>
      {result && (
        <>
          <output className={styles.result}>{result}</output>
          {tool === "brief" && (
            <button
              className="button secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(result);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              {copied ? "Copied" : "Copy brief"}
            </button>
          )}
        </>
      )}
    </section>
  );
}

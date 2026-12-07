"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  backdrops,
  compositions,
  lights,
  photoStyles,
  profileSchema,
  ratios,
  type StudioBatch,
  type ModelProfile,
} from "@/lib/brands/fal-contract";
import type { Asset } from "@/lib/brands/content";
import styles from "./GenerationStudio.module.css";

type Item = { id: string; name: string; asset_id?: string | null };
export function ProductBatch({
  products,
  batch,
  done,
  onChange,
}: {
  products: Item[];
  batch: StudioBatch | null;
  done: string[];
  onChange: (batch: StudioBatch | null) => void;
}) {
  const [selection, setSelection] = useState<string[]>([]);
  const available = products.filter((item) => item.asset_id);
  if (available.length < 2)
    return (
      <p className={styles.hint}>
        Batch photography needs two or more products with photographs.
      </p>
    );
  if (batch)
    return (
      <div className={styles.cost}>
        <strong>
          Batch photography · {done.length} of {batch.productIds.length}{" "}
          submitted
        </strong>
        <span>Review and confirm each product separately.</span>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => onChange(null)}
        >
          Close batch
        </button>
      </div>
    );
  return (
    <details className={styles.tools}>
      <summary>Set up a photo batch</summary>
      <p>
        Select two or three products for individual review. Starting a batch
        uses zero credits.
      </p>
      <div className={styles.checks}>
        {available.map((item) => (
          <label key={item.id}>
            <input
              type="checkbox"
              checked={selection.includes(item.id)}
              disabled={selection.length >= 3 && !selection.includes(item.id)}
              onChange={(e) =>
                setSelection(
                  e.target.checked
                    ? [...selection, item.id]
                    : selection.filter((id) => id !== item.id),
                )
              }
            />
            {item.name}
          </label>
        ))}
      </div>
      <button
        className={styles.secondary}
        type="button"
        disabled={selection.length < 2}
        onClick={() =>
          onChange({ id: crypto.randomUUID(), productIds: selection })
        }
      >
        Review batch
      </button>
    </details>
  );
}

export function getProfile(asset: Asset | undefined): ModelProfile | undefined {
  const read = profileSchema.safeParse(asset?.metadata?.modelProfile);
  return read.success ? read.data : undefined;
}
export function ReferenceLibrary({
  workspace,
  assets,
}: {
  workspace: string;
  assets: Asset[];
}) {
  const router = useRouter();
  const choices = assets.filter(
    (asset) =>
      asset.approved &&
      (asset.kind === "model" ||
        (asset.kind === "image" && asset.metadata?.syntheticModel === true)),
  );
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const selected = choices.find((asset) => asset.id === id) ?? choices[0];
  const current = getProfile(selected);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/brands/generate/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: workspace,
          assetId: selected.id,
          rightsConfirmed: data.has("rights"),
          profile: {
            name: data.get("name"),
            style: data.get("style"),
            background: data.get("background"),
            lighting: data.get("lighting"),
            composition: data.get("composition"),
            ratio: data.get("ratio"),
          },
        }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error || "Unable to save model preferences.");
      setNotice("Model saved to your reference library.");
      router.refresh();
    } catch (e) {
      setNotice(
        e instanceof Error ? e.message : "Unable to save model preferences.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className={styles.tools}>
      <summary>Reference model library</summary>
      {!selected ? (
        <p>
          Upload an authorized reference model in your asset library, or approve
          a studio photograph featuring a synthetic model.
        </p>
      ) : (
        <form onSubmit={save}>
          <label>
            Model image
            <select value={selected.id} onChange={(e) => setId(e.target.value)}>
              {choices.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {getProfile(asset)?.name || asset.name}
                </option>
              ))}
            </select>
          </label>
          <div key={selected.id} className={styles.fields}>
            <label>
              Reference name
              <input
                name="name"
                maxLength={100}
                required
                defaultValue={current?.name || selected.name}
              />
            </label>
            {(
              [
                ["style", "Style", photoStyles],
                ["background", "Background", backdrops],
                ["lighting", "Lighting", lights],
                ["composition", "Composition", compositions],
                ["ratio", "Aspect ratio", ratios],
              ] as const
            ).map(([key, label, choices]) => (
              <label key={key}>
                {label}
                <select
                  name={key}
                  defaultValue={
                    current?.[key] ||
                    String(selected.metadata?.[key] ?? choices[0])
                  }
                >
                  {choices.map((choice) => (
                    <option key={choice}>{choice}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className={styles.checks}>
            <label>
              <input type="checkbox" name="rights" required />I can reuse this
              model image for commercial fashion photography.
            </label>
          </div>
          <button className={styles.secondary} disabled={busy}>
            Save model preferences
          </button>
          <p role="status">{notice}</p>
        </form>
      )}
    </details>
  );
}

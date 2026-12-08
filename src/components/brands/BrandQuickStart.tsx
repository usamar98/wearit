"use client";
import Image from "next/image";
import { useWorkspaceRouter } from "./WorkspaceTransition";
import { useHydrated } from "./useHydrated";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  assetUrl,
  defaultBrief,
  type Asset,
  type Kit,
} from "@/lib/brands/content";
import {
  firstOutputs,
  outputLabels,
  outputStudio,
  saveWorkspace,
  workspaceHref,
  type FirstOutput,
} from "@/lib/brands/merchant-journey";
import styles from "./BrandQuickStart.module.css";

type Props = {
  workspace: string;
  guided?: boolean;
  kit: Kit;
  assets: Asset[];
  initialOutput?: FirstOutput;
  direction?: string;
  experiments?: string[];
  extended: boolean;
};
export default function BrandQuickStart({
  workspace,
  guided = false,
  kit,
  assets,
  initialOutput,
  direction = "",
  experiments = [],
  extended,
}: Props) {
  const router = useWorkspaceRouter();
  const hydrated = useHydrated();
  const originals = assets.filter(
    (asset) => asset.kind === "product" && asset.approved,
  );
  const [output, setOutput] = useState<FirstOutput>(
    guided ? "Static ad" : initialOutput || kit.firstOutput || "Static ad",
  );
  const [selected, setSelected] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState(""),
    [small, setSmall] = useState(false);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [name, setName] = useState("");
  const upload = useRef<{ file: File; id: string } | null>(null),
    draft = useRef<{ product: string; campaign: string } | null>(null);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const open = router.afterSave();
    setBusy(true);
    try {
      let asset = selected;
      if (!asset) {
        if (!file || file.size > 3 * 1024 * 1024)
          throw new Error("Choose a JPG, PNG or WebP under 3 MB.");
        if (upload.current?.file === file) asset = upload.current.id;
        else {
          setStatus("Uploading your private product photograph…");
          const body = new FormData();
          body.set("file", file);
          body.set("permission", "yes");
          body.set("kind", "product");
          body.set("name", name.trim());
          const response = await fetch(
            "/api/brands/assets?workspace=" + workspace,
            { method: "POST", body },
          );
          const result = await response.json();
          if (!response.ok)
            throw new Error(
              result.error || "The image could not be uploaded. Try again.",
            );
          asset = result.id;
          upload.current = { file, id: asset };
        }
      }
      draft.current ??= {
        product: crypto.randomUUID(),
        campaign: crypto.randomUUID(),
      };
      setStatus("Saving your product and campaign draft…");
      const brief = {
        ...defaultBrief,
        outputs: [output],
        platform: kit.platforms[0] || defaultBrief.platform,
        voice: kit.voice,
        style: kit.photography || defaultBrief.style,
        cta: kit.cta || defaultBrief.cta,
        audience: kit.audience,
        direction,
        experiments,
        format: output === "Video" ? "Stories & Reels" : defaultBrief.format,
      };
      const saved = await saveWorkspace({
        action: "firstCampaign",
        workspace,
        ...draft.current,
        asset,
        name: name.trim(),
        brief,
      });
      const studio =
        output === "Carousel" && !extended
          ? "studio/image-ads"
          : outputStudio(output);
      open(workspaceHref(guided ? "dashboard" : studio, workspace, { campaign: saved.id }));
    } catch (err) {
      setStatus(
        err instanceof Error
          ? err.message
          : "Your draft could not be saved. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const image = selected ? assetUrl(workspace, selected) : file ? preview : "";
  return (
    <section className={styles.panel}>
      <div className={styles.intro}>
        <h2>{guided ? "Upload your product" : "Start with one product photo"}</h2>
        <p>{guided ? "Add the garment you want to advertise. Next, choose the photo to use across this campaign." :
          "Save your first product and open its campaign in one step. Your brand kit can come later."}</p>
      </div>
      <form onSubmit={submit} className={styles.form}>
        <fieldset disabled={!hydrated || busy} className={styles.controls}>
          <label>
            Product name
            <input
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Ribbed wool cardigan"
            />
          </label>
          {originals.length > 0 && (
            <label>
              Use a saved original
              <select
                value={selected}
                onChange={(event) => {
                  setSelected(event.target.value);
                  setFile(null);
                  setPreview("");
                  setSmall(false);
                  if (!name.trim())
                    setName(
                      originals.find((a) => a.id === event.target.value)
                        ?.name || "",
                    );
                }}
              >
                <option value="">Upload a new photograph</option>
                {originals.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!selected && (
            <label>
              Product photograph
              <input
                type="file"
                required
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  const next = event.currentTarget.files?.[0] || null;
                  setFile(next);
                  setPreview(
                    next && next.size <= 3 * 1024 * 1024
                      ? URL.createObjectURL(next)
                      : "",
                  );
                  setSmall(false);
                  setStatus(
                    next && next.size > 3 * 1024 * 1024
                      ? "Choose a photograph under 3 MB."
                      : "",
                  );
                }}
              />
              <small>
                JPG, PNG or WebP up to 3 MB. Use even light and keep the entire
                garment visible against a plain background.
              </small>
            </label>
          )}
          {image && (
            <figure className={styles.preview}>
              <Image
                unoptimized
                src={image}
                alt="Selected product photograph"
                width={128}
                height={128}
                onLoad={(event) =>
                  setSmall(
                    Math.min(
                      event.currentTarget.naturalWidth,
                      event.currentTarget.naturalHeight,
                    ) < 800,
                  )
                }
              />
              <figcaption>
                {small
                  ? "The short edge is under 800 px. A larger original can show fabric and stitching more clearly."
                  : "Check that the hem, closures and fabric details are visible."}
              </figcaption>
            </figure>
          )}
          {!guided && <label>
            First output
            <select
              value={output}
              onChange={(event) => setOutput(event.target.value as FirstOutput)}
            >
              {firstOutputs.map((o) => (
                <option key={o} value={o}>
                  {outputLabels[o]}
                </option>
              ))}
            </select>
          </label>}
          {!guided && <p className={styles.price}>
            {output === "Video"
              ? "Drafting costs 0 credits. Video generation requires an eligible package and a separate quote before you confirm."
              : output === "Carousel"
                ? "Drafting costs 0 credits. Paid business plans include multi-card carousels and the campaign ZIP."
                : "Drafting costs 0 credits. The studio shows the cost before you confirm any AI generation."}
          </p>}
          <label className={styles.check}>
            <input type="checkbox" required />I verified the product name and
            have commercial rights to this photograph, including permission from
            anyone pictured.
          </label>
          <button
            className="brand-primary"
            type="submit"
            disabled={Boolean(file && file.size > 3 * 1024 * 1024)}
          >
            {busy ? "Creating campaign draft…" : guided ? "Save product and continue" : "Create campaign draft"}
          </button>
        </fieldset>
        <p aria-live="polite" role="status" className={styles.status}>
          {status}
        </p>
      </form>
    </section>
  );
}

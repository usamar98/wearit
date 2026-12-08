"use client";
import { useEffect, useRef, useState } from "react";
import Link from "./WorkspaceNavLink";
import { workspaceHref } from "@/lib/brands/merchant-journey";
import {
  assetUrl,
  demoPhotos,
  formats,
  fonts,
  templates,
  type Asset,
  type Brief,
  type Design,
} from "@/lib/brands/content";
import {
  cardFile,
  download,
  renderCard,
  type PhotoCache,
} from "@/lib/brands/canvas";
import { trackGrowth } from "@/lib/growth/client";
import type { Stage } from "konva/lib/Stage";
import type { CopyOption } from "@/lib/brands/copy";
import { LayoutComparison } from "./LayoutComparison";
import styles from "./creative-editor.module.css";
type Props = {
  workspace?: string;
  campaign?: string;
  name: string;
  variant?: number;
  variantLabel?: string;
  initial: Design;
  brief: Brief;
  assets?: Asset[];
  revision?: number;
  approvedRevision?: number;
  approved?: boolean;
  extended?: boolean;
  canExport?: boolean;
  aiCopy?: boolean;
  complimentary?: boolean;
  sampleKey?: string;
  kind?: "image" | "carousel";
  packageAvailable?: boolean;
};
export default function BrandEditor({
  complimentary = false,
  workspace = "",
  campaign,
  name,
  variant=1,
  variantLabel,
  initial,
  brief,
  assets = [],
  revision = 0,
  approvedRevision = revision,
  approved = false,
  extended = false,
  canExport = !workspace,
  aiCopy = false,
  sampleKey = "wearit-brand-demo-v1",
  kind,
  packageAvailable = true,
}: Props) {
  const [design, setDesign] = useState(initial),
    [writingOptions, setWritingOptions] = useState<(CopyOption & { label: string })[]>([]),
    [compareLayouts, setCompareLayouts] = useState(false),
    [past, setPast] = useState<Design[]>([]),
    [future, setFuture] = useState<Design[]>([]);
  const [index, setIndex] = useState(0),
    [rev, setRev] = useState(revision),
    [exportRevision, setExportRevision] = useState(approvedRevision),
    [ready, setReady] = useState(approved && canExport),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState(""),
    [error, setError] = useState(""),
    [guides, setGuides] = useState(false),
    [mobile, setMobile] = useState(false),
    [painted, setPainted] = useState(false);
  const copyKey = useRef("");
  const [label,setLabel] = useState(variantLabel || (kind==="carousel" ? "Carousel " : "Image ad ")+variant);
  const previewImages = useRef<PhotoCache>(new Map());
  const host = useRef<HTMLDivElement>(null);
  const displayed = useRef<Stage | null>(null);
  const active = Math.min(index, design.cards.length - 1),
    card = design.cards[active],
    [w, h] = formats[design.format],
    extra = extended || !workspace;
  useEffect(() => () => { displayed.current?.destroy(); displayed.current = null; }, []);
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    const child = document.createElement("div");
    child.className = "brand-konva";
    let stale = false;
    setPainted(false);
    setError("");
    const frame = requestAnimationFrame(() => {
      renderCard(child, design, active, workspace, previewImages.current, 520)
        .then((stage) => {
          if (stale) { stage.destroy(); return; }
          // Swap only when the new artwork is painted. Export uses its own full-size stage.
          displayed.current?.destroy();
          displayed.current = stage;
          root.replaceChildren(child);
          setPainted(true);
        })
        .catch(() => {
          if (stale) return;
          displayed.current?.destroy();
          displayed.current = null;
          root.replaceChildren();
          setError("The preview could not load. Check the selected photograph and logo.");
        });
    });
    return () => {
      stale = true;
      cancelAnimationFrame(frame);
    };
  }, [design, active, workspace]);
  function update(next: Design) {
    setPast((p) => [...p.slice(-29), design]);
    setFuture([]);
    setDesign(next);
    setReady(false);
    setNote("");
  }
  function change(patch: Partial<Design>) {
    update({ ...design, ...patch });
  }
  function editCard(patch: Partial<typeof card>) {
    change({
      cards: design.cards.map((c, i) =>
        i === active ? { ...c, ...patch } : c,
      ),
    });
  }
  function history(redo: boolean) {
    const list = redo ? future : past;
    if (!list.length) return;
    const next = list[list.length - 1];
    if (redo) {
      setPast([...past, design]);
      setFuture(future.slice(0, -1));
    } else {
      setFuture([...future, design]);
      setPast(past.slice(0, -1));
    }
    setDesign(next);
    setReady(false);
  }
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setNote("");
    try {
      await fn();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }
  async function save(approve: boolean) {
    if (workspace) {
      const res = await fetch("/api/brands/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "design",
          workspace,
          id: campaign,
          design,
          revision: rev,
          approved: approve,
          ...(variant>1 ? {variant,label} : {}),
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Unable to save.");
      setRev(body.revision);
      setExportRevision(body.revision);
      // Reloads should reopen the saved revision, even if the merchant changed a card's photo.
      const url = new URL(window.location.href);
      if (url.searchParams.has("source")) {
        url.searchParams.delete("source");
        window.history.replaceState(null, "", url);
      }
    } else {
      try {
        sessionStorage.setItem(sampleKey, JSON.stringify(design));
      } catch {
        /* Preview remains usable when storage is disabled. */
      }
    }
    setReady(approve);
    setNote(approve ? "Design approved for export." : "Draft saved.");
  }
  async function suggestCopy() {
    if (!copyKey.current) copyKey.current = crypto.randomUUID();
    const res = await fetch("/api/brands/copy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspace,
        campaign,
        key: copyKey.current,
        confirm: true,
      }),
    });
    const suggestion = await res.json();
    if (!res.ok)
      throw new Error(suggestion.error || "Copy suggestion unavailable.");
    copyKey.current = "";
    if (Array.isArray(suggestion.options) && suggestion.options.length) {
      setWritingOptions(suggestion.options);
      setNote("Three copy options are ready. Choose one to apply to the selected card.");
    } else {
      applyCopy(suggestion);
    }
  }
  function applyCopy(suggestion: CopyOption) {
    update({
      ...design,
      copy: suggestion.copy,
      script: suggestion.script,
      hooks: suggestion.hooks,
      variations: suggestion.variations,
      cards: design.cards.map((c, i) =>
        i === active
          ? {
              ...c,
              title: suggestion.title,
              caption: suggestion.caption,
              cta: suggestion.cta,
            }
          : c,
      ),
    });
    setWritingOptions([]);
    setNote(
      "Copy suggestions applied. Review your product claims before approving.",
    );
  }
  async function authorizeExport(format: "png" | "jpeg" | "zip") {
    if (!workspace) return;
    const res = await fetch("/api/brands/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "export",
        workspace,
        id: campaign,
        revision: exportRevision,
        kind: design.cards.length > 1 ? "carousel" : "image",
        ...(variant>1 ? {variant} : {}),
        format,
      }),
    });
    if (!res.ok)
      throw new Error(
        (await res.json()).error || "Export authorization failed.",
      );
  }
  async function archive() {
    await authorizeExport("zip");
    if (workspace && campaign) {
      const { downloadCampaignPackage } = await import("@/lib/brands/download-campaign-package");
      await downloadCampaignPackage(workspace, campaign);
      trackGrowth("brand_campaign_exported", campaign + "-" + exportRevision + "-zip");
      setNote("Campaign ZIP downloaded.");
      return;
    }
    const { zipSync, strToU8 } = await import("fflate");
    const folder = brief.platform.toLowerCase() + "/",
      files: Record<string, Uint8Array> = {};
    for (let n = 0; n < design.cards.length; n++)
      files[folder + "card-" + (n + 1) + ".png"] = new Uint8Array(
        await (await cardFile(design, n, workspace, "png")).arrayBuffer(),
      );
    for (const id of design.videoIds) {
      const r = await fetch(assetUrl(workspace, id) + "&download=1");
      if (!r.ok) throw new Error("A selected video is unavailable.");
      files[folder + id + ".mp4"] = new Uint8Array(await r.arrayBuffer());
    }
    const sourceIds = new Set(
      design.cards
        .map((card) => card.photo)
        .filter((id): id is string => Boolean(id)),
    );
    for (const id of sourceIds) {
      const url = assetUrl(workspace, id);
      const response = await fetch(workspace ? url + "&download=1" : url);
      const mime = response.headers.get("content-type")?.split(";")[0];
      const ext =
        mime === "image/webp"
          ? "webp"
          : mime === "image/png"
            ? "png"
            : mime === "image/jpeg"
              ? "jpg"
              : null;
      if (!response.ok || !ext)
        throw new Error(
          "A campaign photograph could not be downloaded. Review your selected sources.",
        );
      files["photographs/" + id + "." + ext] = new Uint8Array(
        await response.arrayBuffer(),
      );
    }
    files["captions.txt"] = strToU8(
      design.cards
        .map((card, i) =>
          ["Card " + (i + 1), card.title, card.caption, card.offer, card.cta]
            .filter(Boolean)
            .join("\n"),
        )
        .join("\n\n"),
    );
    files["campaign-brief.json"] = strToU8(
      JSON.stringify({ name, ...brief }, null, 2),
    );
    files["advertising-copy.txt"] = strToU8(
      [
        name,
        design.copy,
        ...design.cards.map((c) =>
          [c.title, c.caption, c.offer, c.cta].filter(Boolean).join("\n"),
        ),
        "Creative hooks",
        design.hooks,
        "Video script",
        design.script,
        "Testing variations",
        design.variations,
        ...brief.experiments,
      ].join("\n\n"),
    );
    download(
      new Blob([new Uint8Array(zipSync(files, { level: 0 })).buffer], {
        type: "application/zip",
      }),
      "wearbrief-campaign.zip",
    );
    if (campaign)
      trackGrowth("brand_campaign_exported", campaign + "-" + rev + "-zip");
    setNote("Campaign ZIP downloaded.");
  }
  const photos = workspace
    ? assets.filter(
        (a) => a.approved && ["product", "image", "design"].includes(a.kind),
      )
    : Object.keys(demoPhotos).map((id, i) => ({
        id,
        name: ["Street style", "Winter edit", "Party edit"][i],
      }));
  return (
    <section className="brand-editor">
      {variant>1 && <label>Variation name<input value={label} maxLength={80} onChange={e=>{setLabel(e.target.value);setReady(false);}} /></label>}
      <div className="brand-toolbar">
        <button disabled={busy || !past.length} onClick={() => history(false)}>
          Undo
        </button>
        <button disabled={busy || !future.length} onClick={() => history(true)}>
          Redo
        </button>
        <button aria-pressed={guides} onClick={() => setGuides(!guides)}>
          Safe zones
        </button>
        <button aria-pressed={mobile} onClick={() => setMobile(!mobile)}>
          Mobile preview
        </button>
        <button type="button" aria-expanded={compareLayouts} onClick={() => setCompareLayouts(!compareLayouts)}>
          Compare layouts
        </button>
      </div>
      {compareLayouts && <LayoutComparison design={design} index={active} workspace={workspace}
        photos={previewImages} disabled={busy} onApply={(template) => {
          change({ template });
          setCompareLayouts(false);
        }} />}
      <div className="be-grid">
        <div className="be-preview">
          <div
            className={"be-frame" + (mobile ? " small" : "")}
            style={{ aspectRatio: w + "/" + h }}
          >
            <div
              className="be-art"
              ref={host}
              aria-busy={!painted && !error}
              aria-label={"Advertisement preview for " + card.title}
              role="img"
            />
            {!painted && !error && <span className={styles.painting} role="status">Preparing preview…</span>}
            {guides && <div className="be-guides" />}
          </div>
          <small>
            {w} × {h} px · Card {active + 1} of {design.cards.length}
          </small>
          {design.cards.length > 1 && (
            <nav className={styles.storyboard} aria-label="Carousel storyboard">
              {design.cards.map((slide, i) => (
                <button type="button" key={i} aria-pressed={i === active} onClick={() => setIndex(i)}>
                  <span>{String(i + 1).padStart(2, "0")}</span>{slide.title}
                </button>
              ))}
            </nav>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <fieldset className="be-controls" disabled={busy}>
          <legend>Design controls</legend>
          <label>
            Template
            <select
              value={design.template}
              onChange={(e) => {
                const n = +e.target.value;
                change({
                  template: n,
                  background: templates[n][3],
                  ink: templates[n][4],
                });
              }}
            >
              {templates.map(([t, group], i) => (
                <option key={t} value={i}>
                  {t} · {group}
                </option>
              ))}
            </select>
          </label>
          <label>
            Placement
            <select
              value={design.format}
              onChange={(e) =>
                change({ format: e.target.value as Design["format"] })
              }
            >
              {Object.keys(formats).map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label>
            Photograph
            <select
              value={card.photo || ""}
              onChange={(e) => editCard({ photo: e.target.value || null })}
            >
              <option value="">Choose photograph</option>
              {photos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          {(["title", "caption", "offer", "cta"] as const).map((k, i) => (
            <label key={k}>
              {
                [
                  "Headline",
                  "Caption",
                  "Verified price or offer",
                  "Call to action",
                ][i]
              }
              <input
                maxLength={k === "caption" ? 1400 : 160}
                value={card[k]}
                onChange={(e) => editCard({ [k]: e.target.value })}
              />
            </label>
          ))}
          <details>
            <summary>Typography, crop and layers</summary>
            <div className="be-fields">
              <label>
                Headline width
                <input
                  type="range"
                  min=".5"
                  max="1"
                  step=".01"
                  value={card.headlineWidth ?? 1}
                  onChange={(e) => editCard({ headlineWidth: +e.target.value })}
                />
              </label>
              <label>
                Headline horizontal position
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  disabled={(card.headlineWidth ?? 1) === 1}
                  value={card.headlineX ?? 0}
                  onChange={(e) => editCard({ headlineX: +e.target.value })}
                />
              </label>
              <label>
                Headline vertical position
                <input
                  type="range"
                  min=".04"
                  max=".6"
                  step=".01"
                  value={card.headlineTop ?? 0.22}
                  onChange={(e) => editCard({ headlineTop: +e.target.value })}
                />
              </label>
              <label>
                Button position
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  value={
                    card.buttonX ??
                    (design.align === "center"
                      ? 0.5
                      : design.align === "right"
                        ? 1
                        : 0)
                  }
                  onChange={(e) => editCard({ buttonX: +e.target.value })}
                />
              </label>
              {workspace && design.logo && (
                <label>
                  Logo size
                  <input
                    type="range"
                    min=".5"
                    max="2"
                    step=".05"
                    value={design.logoScale ?? 1}
                    onChange={(e) => change({ logoScale: +e.target.value })}
                  />
                </label>
              )}
              <label>
                Brand name
                <input
                  value={design.brand}
                  maxLength={160}
                  onChange={(e) => change({ brand: e.target.value })}
                />
              </label>
              <label>
                Typeface
                <select
                  value={design.font}
                  onChange={(e) =>
                    change({ font: e.target.value as Design["font"] })
                  }
                >
                  {fonts.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <label>
                Alignment
                <select
                  value={design.align}
                  onChange={(e) =>
                    change({ align: e.target.value as Design["align"] })
                  }
                >
                  {["left", "center", "right"].map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </label>
              <label>
                Headline size
                <input
                  type="range"
                  min=".5"
                  max="1.6"
                  step=".05"
                  value={design.size}
                  onChange={(e) => change({ size: +e.target.value })}
                />
              </label>
              {(["background", "ink"] as const).map((k) => (
                <label key={k}>
                  {k === "ink" ? "Text color" : "Background color"}
                  <input
                    type="color"
                    value={design[k]}
                    onChange={(e) => change({ [k]: e.target.value })}
                  />
                </label>
              ))}
              {(["x", "y", "zoom"] as const).map((k, i) => (
                <label key={k}>
                  {["Horizontal crop", "Vertical crop", "Zoom"][i]}
                  <input
                    type="range"
                    min={k === "zoom" ? 1 : 0}
                    max={k === "zoom" ? 3 : 1}
                    step=".01"
                    value={card[k]}
                    onChange={(e) => editCard({ [k]: +e.target.value })}
                  />
                </label>
              ))}
              {workspace && (
                <>
                  <label>
                    Logo
                    <select
                      value={design.logo || ""}
                      onChange={(e) => change({ logo: e.target.value || null })}
                    >
                      <option value="">No logo</option>
                      {assets
                        .filter((a) => a.kind === "logo")
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Logo position
                    <select
                      value={design.logoCorner}
                      onChange={(e) =>
                        change({
                          logoCorner: e.target.value as Design["logoCorner"],
                        })
                      }
                    >
                      {[
                        "Top left",
                        "Top right",
                        "Bottom left",
                        "Bottom right",
                      ].map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={design.logoFront}
                      onChange={(e) => change({ logoFront: e.target.checked })}
                    />{" "}
                    Place logo above text panel
                  </label>
                </>
              )}
            </div>
          </details>
          <details>
            <summary>Campaign copy and video script</summary>
              {aiCopy && writingOptions.length === 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(suggestCopy)}
              >
                Suggest campaign copy · {complimentary ? "Complimentary" : "1 research credit"}
              </button>
            )}
            {writingOptions.length > 0 && (
              <div className={styles.writing} aria-label="Copy options">
                {writingOptions.map(option => (
                  <article key={option.label}>
                    <small>{option.label}</small><strong>{option.title}</strong>
                    <p>{option.copy}</p>
                    <button type="button" onClick={() => applyCopy(option)}>Use {option.label.toLowerCase()}</button>
                  </article>
                ))}
                  <button type="button" onClick={() => { setWritingOptions([]); setNote("Your current copy was kept."); }}>Keep current copy</button>
              </div>
            )}
            {(["copy", "script", "hooks", "variations"] as const).map(
              (k, i) => (
                <label key={k}>
                  {
                    [
                      "Advertising copy",
                      "Video script",
                      "Creative hooks",
                      "A/B testing variations",
                    ][i]
                  }
                  <textarea
                    maxLength={1400}
                    value={design[k]}
                    onChange={(e) => change({ [k]: e.target.value })}
                  />
                </label>
              ),
            )}
          </details>
          {extra && (
            <details>
              <summary>Carousel cards and campaign videos</summary>
              <div className="brand-toolbar">
                {design.cards.map((_, i) => (
                  <button
                    key={i}
                    aria-pressed={active === i}
                    onClick={() => setIndex(i)}
                  >
                    Card {i + 1}
                  </button>
                ))}
              </div>
              <div className="brand-toolbar">
                {kind === "image" && campaign ? (
                  <Link href={workspaceHref("studio/carousel-ads", workspace, { campaign })}>
                    Open carousel editor
                  </Link>
                ) : (
                <button
                  disabled={design.cards.length >= 10}
                  onClick={() => {
                    const n = design.cards.length === 1 ? 2 : 1;
                    change({
                      cards: [
                        ...design.cards,
                        ...Array.from({ length: n }, () => ({ ...card })),
                      ],
                    });
                    setIndex(design.cards.length);
                  }}
                >
                  Add {design.cards.length === 1 ? "two cards" : "a card"}
                </button>
                )}
                <button
                  disabled={design.cards.length <= (kind === "carousel" ? 3 : 1)}
                  onClick={() => {
                    change({
                      cards:
                        design.cards.length === 3
                          ? [card]
                          : design.cards.filter((_, i) => active !== i),
                    });
                    setIndex(0);
                  }}
                >
                  Remove card
                </button>
                <button
                  disabled={!active}
                  onClick={() => {
                    const cards = [...design.cards];
                    [cards[active - 1], cards[active]] = [
                      cards[active],
                      cards[active - 1],
                    ];
                    change({ cards });
                    setIndex(active - 1);
                  }}
                >
                  Move earlier
                </button>
              </div>
              {assets
                .filter((a) => a.kind === "video" && a.approved)
                .map((a) => (
                  <label key={a.id}>
                    <input
                      type="checkbox"
                      checked={design.videoIds.includes(a.id)}
                      onChange={(e) =>
                        change({
                          videoIds: e.target.checked
                            ? [...design.videoIds, a.id]
                            : design.videoIds.filter((id) => id !== a.id),
                        })
                      }
                    />{" "}
                    Include {a.name}
                  </label>
                ))}
            </details>
          )}
        </fieldset>
      </div>
      <div className="brand-toolbar">
        <button
          disabled={busy || !painted}
          onClick={() => run(() => save(false))}
        >
          Save draft
        </button>
        <button
          className="brand-primary"
          disabled={
            busy ||
            !painted ||
            !canExport ||
            !card.title.trim() ||
            design.cards.some((c) => !c.photo || !c.title.trim())
          }
          onClick={() => run(() => save(true))}
        >
          {ready ? "Approved" : "Approve design"}
        </button>
        {(["png", "jpeg"] as const).map((type) => (
          <button
            key={type}
            disabled={busy || !ready || !painted}
            onClick={() =>
              run(async () => {
                await authorizeExport(type);
                download(
                  await cardFile(design, active, workspace, type),
                  "wearbrief-card-" + (active + 1) + "." + type,
                );
                if (campaign)
                  trackGrowth(
                    "brand_campaign_exported",
                    campaign + "-" + rev + "-" + active + "-" + type,
                  );
                setNote(type.toUpperCase() + " downloaded.");
              })
            }
          >
            Download {type.toUpperCase()}
          </button>
        ))}
        {!canExport && (
          <Link href={"/brands/billing?workspace=" + workspace}>
            Choose a package to approve and export
          </Link>
        )}
        {extra && packageAvailable && (
          <button
            disabled={busy || !ready || !painted}
            onClick={() => run(archive)}
          >
            Download campaign ZIP
          </button>
        )}
      </div>
      <p role="status">{busy ? "Working…" : note}</p>
    </section>
  );
}

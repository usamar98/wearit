"use client";

import { useDeferredValue, useEffect, useRef, useState, type RefObject } from "react";
import type { Stage } from "konva/lib/Stage";
import { formats, templates, type Design } from "@/lib/brands/content";
import { renderCard, type PhotoCache } from "@/lib/brands/canvas";
import styles from "./creative-editor.module.css";

type Preview = { design: Design; index: number; workspace: string; photos: RefObject<PhotoCache> };
function Thumbnail({ design, index, workspace, photos, template }: Preview & { template: number }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!host.current) return;
    const element = document.createElement("div");
    host.current.replaceChildren(element);
    let disposed = false;
    let stage: Stage | undefined;
    renderCard(element, { ...design, template }, index, workspace, photos.current, 240)
      .then(result => { if (disposed) result.destroy(); else { stage = result; setFailed(false); } })
      .catch(() => { if (!disposed) setFailed(true); });
    return () => { disposed = true; stage?.destroy(); element.remove(); };
  }, [design, index, workspace, photos, template]);
  const [width, height] = formats[design.format];
  return <span className={styles.thumbFrame} aria-hidden="true">
    <span ref={host} className={styles.thumb} style={{ aspectRatio: width / height, width: `min(100%, calc(var(--thumb-height) * ${width / height}))` }} />
    {failed && <span className={styles.unavailable}>Preview unavailable</span>}
  </span>;
}

export function LayoutComparison({ design, index, workspace, photos, onApply, disabled }: Preview & {
  onApply: (template: number) => void; disabled: boolean;
}) {
  const deferred = useDeferredValue(design);
  const current = design.template;
  const candidates = [current];
  const layouts = new Set([templates[current][2]]);
  for (const [i, template] of templates.entries()) {
    if (!layouts.has(template[2])) {
      candidates.push(i);
      layouts.add(template[2]);
    }
    if (candidates.length === 3) break;
  }
  return <section className={styles.comparison} aria-label="Layout comparison">
    <h3>Compare layouts</h3>
    <div className={styles.choices}>{candidates.map(template => (
      <button type="button" disabled={disabled} aria-pressed={template === current}
        key={template} onClick={() => onApply(template)}>
        <Thumbnail design={deferred} index={Math.min(index, deferred.cards.length - 1)} workspace={workspace} photos={photos} template={template} />
        <strong>{templates[template][0]}</strong>
        <small>{templates[template][2]} layout</small>
      </button>
    ))}</div>
  </section>;
}

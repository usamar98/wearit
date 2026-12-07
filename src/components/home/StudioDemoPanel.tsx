import Image from "next/image";
import { Check, Focus } from "lucide-react";
import type { CSSProperties } from "react";
import styles from "./studio-demo-panel.module.css";

const garments = [
  { name: "Striped knit", format: "Flat lay", source: "knit-flat", result: "knit-studio", detail: "Stripes", sourceFocus: "50% 48%", modelFocus: "50% 41%" },
  { name: "Oxford shirt", format: "Hanger", source: "shirt-hanger", result: "shirt-studio", detail: "Collar", sourceFocus: "50% 30%", modelFocus: "50% 29%" },
  { name: "Quilted jacket", format: "Mannequin", source: "jacket-ghost", result: "jacket-studio", detail: "Quilting", sourceFocus: "70% 46%", modelFocus: "70% 45%" },
] as const;

const directions = [
  { scene: "Studio", photo: "knit-studio", pose: "Standing", framing: "Three-quarter portrait", direction: "Soft studio light" },
  { scene: "Street", photo: "knit-street", pose: "Walking", framing: "Street portrait", direction: "Natural street light" },
  { scene: "Interior", photo: "knit-interior", pose: "Seated", framing: "Seated portrait", direction: "Window light" },
] as const;

function Photo({ file, alt, sizes = "(max-width: 600px) 33vw, 220px" }: {
  file: string;
  alt: string;
  sizes?: string;
}) {
  return <Image src={`/studio-scroll/${file}.webp`} alt={alt} fill sizes={sizes} draggable={false} />;
}

function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}

function OnModel({ progress }: { progress: number }) {
  return (
    <div className={styles.pairGrid}>
      {garments.map((item, index) => {
        const enter = clamp(progress * 5 - index * .35);
        const reveal = clamp((progress - .21) * 2.5 - index * .31);
        const wipe = reveal * 125;
        return (
          <div className={styles.pairLane} key={item.name}>
            <figure className={styles.sourceFrame} style={{ transform: `translateY(${(1 - enter) * 9}px)`, opacity: .55 + enter * .45 }}>
              <Photo file={item.source} alt={`${item.name} photographed as a ${item.format.toLowerCase()}`} />
              <figcaption className={styles.imageLabel}>{item.format}</figcaption>
            </figure>
            <figure className={styles.modelFrame}>
              <div className={styles.reveal} style={{ "--wipe": wipe + "%" } as CSSProperties}>
                <Photo file={item.result} alt={`The same ${item.name.toLowerCase()} on a model`} />
              </div>
              <figcaption className={styles.imageLabel} style={{ opacity: clamp(reveal * 3 - 1) }}>On model</figcaption>
            </figure>
          </div>
        );
      })}
    </div>
  );
}

function Collection({ progress }: { progress: number }) {
  const completion = garments.map((_, index) => clamp(progress * 3.6 - index * 1.14));
  const ready = completion.filter(amount => amount === 1).length;
  return (
    <div className={styles.collection}>
      <div className={styles.panelHead}>
        <strong>Collection batch</strong>
        <span className={styles.counter}>{ready} of {garments.length} ready</span>
      </div>
      <div className={styles.batchProgress} aria-hidden="true"><i style={{ width: `${100 * completion.reduce((sum, value) => sum + value, 0) / garments.length}%` }} /></div>
      <div className={styles.batchGrid}>
        {garments.map((item, index) => (
          <figure className={styles.batchCard} key={item.name}>
            <div className={styles.batchImage}>
              <Photo file={item.source} alt="" />
              <div className={styles.batchResult} style={{ "--wipe": completion[index] * 125 + "%" } as CSSProperties}>
                <Photo file={item.result} alt={`On-model result for the ${item.name.toLowerCase()}`} />
              </div>
            </div>
            <figcaption className={styles.batchCaption}>
              <span className={styles.miniSource}><Photo file={item.source} alt="" sizes="48px" /></span>
              <span><b>{item.name}</b><small>{index < ready ? "Ready" : completion[index] > 0 ? "Generating" : "Queued"}</small></span>
              {index < ready && <Check size={14} aria-hidden="true" />}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

function Editorial({ progress }: { progress: number }) {
  const index = Math.min(directions.length - 1, Math.floor(progress * directions.length));
  const active = directions[index];
  return (
    <div className={styles.editorial}>
      <figure className={styles.editorialPhoto}>
        {directions.map((entry, i) => (
          <div key={entry.scene} className={styles.scenePhoto} aria-hidden={i !== index} style={{ opacity: i === index ? 1 : 0 }}>
            <Photo file={entry.photo} alt={`The striped knit photographed on the same model in the ${entry.scene.toLowerCase()} setting`} sizes="(max-width: 600px) 59vw, 400px" />
          </div>
        ))}
        <figcaption className={styles.imageLabel}>{active.scene} · {active.pose}</figcaption>
      </figure>
      <div className={styles.direction}>
        <strong className={styles.directionHeading}>Creative direction</strong>
        <div className={styles.sourceChip}>
          <span className={styles.miniSource}><Photo file="knit-flat" alt="" sizes="54px" /></span>
          <span><small>Garment</small><b>Striped knit</b></span>
        </div>
        <div className={styles.sceneGroup}>
          <small>Scene</small>
          <ol className={styles.sceneList}>
            {directions.map((entry, i) => (
              <li key={entry.scene} data-current={i === index ? "" : undefined}>
                <span className={styles.sceneThumb}><Photo file={entry.photo} alt="" sizes="75px" /></span>
                <span>{entry.scene}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className={styles.directionNote}><small>Photo brief</small><b>{active.framing}</b><span>{active.direction}</span></div>
      </div>
    </div>
  );
}

function Details({ progress }: { progress: number }) {
  const index = Math.min(garments.length - 1, Math.floor(progress * garments.length));
  const garment = garments[index];
  const [left, top] = garment.modelFocus.split(" ");
  return (
    <div className={styles.details}>
      <div className={styles.panelHead}>
        <strong>Detail check</strong>
        <span className={styles.counter}><Focus size={14} aria-hidden="true" /> {garment.detail}</span>
      </div>
      <div className={styles.detailPairs}>
        <figure className={styles.detailFrame}>
          {garments.map((item, i) => (
            <div key={item.name} className={styles.scenePhoto} aria-hidden={i !== index} style={{ opacity: i === index ? 1 : 0 }}>
              <Photo file={item.result} alt={`${item.name} on a model with the ${item.detail.toLowerCase()} selected for comparison`} sizes="(max-width: 600px) 45vw, 330px" />
            </div>
          ))}
          <span aria-hidden="true" className={styles.focusRing} style={{ left, top }} />
          <figcaption className={styles.imageLabel}>{garment.name}</figcaption>
        </figure>
        <div className={styles.detailSamples}>
          {["Source detail", "On-model detail"].map((label, sample) => (
            <figure className={styles.detailFrame} key={label}>
              {garments.map((item, i) => (
                <div key={item.name} className={styles.crop} aria-hidden={i !== index}
                  style={{ "--focus": sample === 0 ? item.sourceFocus : item.modelFocus, opacity: i === index ? 1 : 0 } as CSSProperties}>
                  <Photo file={sample === 0 ? item.source : item.result} alt={`${item.detail} on the ${item.name.toLowerCase()}, ${label.toLowerCase()}`} sizes="(max-width: 600px) 85vw, 650px" />
                </div>
              ))}
              <figcaption className={styles.imageLabel}>{label}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}

export function StudioDemoPanel({ step, phase, animated }: { step: number; phase: number; animated: boolean }) {
  const progress = animated ? clamp(phase) : 1;
  const panels = [OnModel, Collection, Editorial, Details];
  const Panel = panels[step];
  if (!Panel) return null;
  return <div className={styles.panel} data-studio-demo={step}><Panel progress={progress} /></div>;
}

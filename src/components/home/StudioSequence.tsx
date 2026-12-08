"use client";

import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import { StudioDemoPanel } from "./StudioDemoPanel";
import styles from "./studio-sequence.module.css";

const chapters = [
  { title: "On the model", copy: "Start with a flat lay, a hanger shot or a ghost mannequin. See each garment styled on a model." },
  { title: "The collection", copy: "Follow a small collection through the studio, from individual product photos to a matching set of catalog images." },
  { title: "Art direction", copy: "Take the same striped knit from a studio portrait to a city street and a sunlit interior. Watch the scene, pose and framing change." },
  { title: "The details", copy: "Look closer at the stripes, stitching and knit texture. Compare the garment with the on-model result before approving a shot." },
];

const DemoPanel = memo(StudioDemoPanel);
const clamp = (value: number) => Math.min(1, Math.max(0, value));
function ramp(value: number, start: number, end: number) {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
}

export default function StudioSequence() {
  const sequence = useRef<HTMLElement>(null);
  const [phases, setPhases] = useState<number[] | null>(null);

  useEffect(() => {
    const root = sequence.current!;
    const stage = root.querySelector<HTMLElement>("[data-scroll-stage]")!;
    const actions = root.querySelector<HTMLElement>("[data-studio-actions]")!;
    const cards = Array.from(root.querySelectorAll<HTMLElement>("[data-studio-step]"));
    const wide = matchMedia("(min-width: 992px) and (min-height: 520px)");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let disposeMode = () => {};

    function configure() {
      disposeMode();
      let frame = 0;
      let observer: IntersectionObserver | undefined;
      let near = true;
      let last: number[] | null = null;
      const mode = reduced.matches ? "static" : wide.matches ? "pinned" : "stacked";
      root.dataset.presentation = mode;
      delete root.dataset.activeStep;
      actions.inert = false;

      // Update the sample panels only when their own frame changes. The stage
      // transforms stay continuous and do not require a React render.
      function updatePanels(values: number[]) {
        const ticks = values.map(value => Math.round(clamp(value) * 72) / 72);
        if (!last || ticks.some((value, i) => value !== last![i])) {
          last = ticks;
          setPhases(ticks);
        }
      }

      function draw() {
        frame = 0;
        const bounds = root.getBoundingClientRect();
        const p = clamp(-bounds.top / Math.max(1, bounds.height - stage.clientHeight));
        const open = ramp(p, 0.025, 0.145) * (1 - ramp(p, 0.873, 0.978));
        const show = ramp(p, 0.103, 0.158) * (1 - ramp(p, 0.865, 0.927));
        const end = ramp(p, 0.945, 0.989);
        root.style.setProperty("--open", open.toFixed(5));
        root.style.setProperty("--demo-opacity", show.toFixed(4));
        root.style.setProperty("--actions-opacity", end.toFixed(4));
        actions.inert = end < 0.5;
        const scene = (p - 0.14) / 0.185;
        const current = Math.min(3, Math.max(0, Math.floor(scene)));
        const towardNext = ramp(scene - current, 0.72, 1);
        const center = current + (current < 3 ? towardNext : 0)
          - 0.46 * (1 - ramp(p, 0.105, 0.16)) + 0.55 * ramp(p, 0.856, 0.93);
        root.dataset.activeStep = p < 0.14 ? "intro" : p >= 0.90 ? "outro" : String(Math.round(Math.min(3, Math.max(0, center))));
        cards.forEach((card, i) => {
          const offset = i - center;
          const distance = Math.min(1, Math.abs(offset));
          card.style.setProperty("--offset", offset.toFixed(5));
          card.style.setProperty("--copy-opacity", (1 - ramp(distance, 0.02, 0.8)).toFixed(4));
          card.style.setProperty("--card-opacity", (1 - 0.71 * distance).toFixed(4));
        });
        updatePanels(cards.map((_, i) => (scene - i + 0.045) / 0.73));
      }
      function queueDraw() {
        if (near && !frame) frame = requestAnimationFrame(draw);
      }

      if (mode === "pinned") {
        draw();
        observer = new IntersectionObserver(([entry]) => {
          near = entry.isIntersecting;
          if (near) queueDraw();
        }, { rootMargin: "150px 0px" });
        observer.observe(root);
        window.addEventListener("scroll", queueDraw, { passive: true });
        window.addEventListener("resize", queueDraw);
      } else if (mode === "stacked") {
        const starts = new Map<number, number>();
        const values = cards.map(() => 0);
        updatePanels(values);
        function play(now: number) {
          frame = 0;
          for (const [i, start] of starts) {
            values[i] = clamp((now - start) / 2200);
            if (values[i] === 1) starts.delete(i);
          }
          updatePanels(values);
          if (starts.size) frame = requestAnimationFrame(play);
        }
        observer = new IntersectionObserver(entries => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const board = entry.target as HTMLElement;
            starts.set(Number(board.dataset.demoBoard), performance.now());
            observer!.unobserve(board);
          }
          if (!frame && starts.size) frame = requestAnimationFrame(play);
        }, { rootMargin: "0px 0px -20% 0px" });
        root.querySelectorAll("[data-demo-board]").forEach(board => observer!.observe(board));
      } else {
        setPhases(null);
      }
      disposeMode = () => {
        observer?.disconnect();
        cancelAnimationFrame(frame);
        window.removeEventListener("scroll", queueDraw);
        window.removeEventListener("resize", queueDraw);
      };
    }
    configure();
    wide.addEventListener("change", configure);
    reduced.addEventListener("change", configure);
    return () => {
      disposeMode();
      wide.removeEventListener("change", configure);
      reduced.removeEventListener("change", configure);
    };
  }, []);

  return (
    <section ref={sequence} id="studio-sequence" className={styles.sequence} aria-labelledby="studio-sequence-title">
      <a className={styles.skip} href="#transformations" onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const next = document.getElementById("transformations");
        if (!next) return;
        event.preventDefault();
        if (location.hash !== "#transformations") history.pushState(null, "", "#transformations");
        next.focus({ preventScroll: true });
        next.scrollIntoView({ behavior: "instant", block: "start" });
      }}>Skip studio walkthrough</a>
      <div className={styles.stage} data-scroll-stage="">
        <div className={styles.iris} aria-hidden="true" />
        <header className={styles.intro}>
          <p className={styles.kicker}>Inside the studio</p>
          <h2 id="studio-sequence-title" className={styles.title}>
            <span data-title-half="">From a garment photo.</span>{" "}
            <em data-title-half="">To a full campaign.</em>
          </h2>
          <span className={styles.scrollHint} aria-hidden="true"><ArrowDown size={16} /> Scroll to explore</span>
        </header>
        <div className={styles.chapters}>
          {chapters.map(({title, copy}, i) => (
            <article className={styles.chapter} data-studio-step={i} key={title}>
              <div className={styles.copy}>
                <span className={styles.count}><b>0{i + 1}</b> / 04</span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
              <div className={styles.board} data-demo-board={i}>
                <DemoPanel step={i} phase={phases?.[i] ?? 1} animated={phases !== null} />
              </div>
            </article>
          ))}
        </div>
        <div className={styles.actions} data-studio-actions="">
          <Link className={styles.primary} prefetch={false} href="/brands/dashboard?new=1">Create campaign <ArrowUpRight size={16} aria-hidden="true" /></Link>
          <Link className={styles.secondary} prefetch={false} href="/brands/studio/photography">Open Fashion Studio</Link>
        </div>
      </div>
    </section>
  );
}

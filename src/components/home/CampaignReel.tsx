"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Play,
  X,
} from "lucide-react";
import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import styles from "./studio-home.module.css";

const studies = [
  {
    label: "Garment detail",
    position: "50% 50%",
    src: "/home-studio/garment-detail.webp",
    alt: "Brown buttons and ribbed hem of a burgundy knit cardigan",
    title: "The knit, up close.",
    description:
      "This crop of WearBrief’s cardigan example shows the placket, stitch and color. A close reference gives you details to check in the finished photograph.",
    href: "/brands/ai-fashion-photography",
    link: "Explore fashion photography",
  },
  {
    label: "Model photography",
    position: "50% 17%",
    src: "/editorial/off-duty.webp",
    alt: "Model wearing a black jacket, cream knit and tailored trousers on a stone-lined street",
    title: "Tailoring in daylight.",
    description:
      "An editorial menswear reference from WearBrief’s sample collection. The street campaign uses this photograph as an editable starting point.",
    href: "/brands/demo?example=street",
    link: "Edit the street campaign",
  },
  {
    label: "Lifestyle editorial",
    position: "50% 8%",
    src: "/editorial/winter-wedding.webp",
    alt: "Model in an olive satin dress photographed in a winter garden",
    title: "Satin in the garden.",
    description:
      "Natural light and a quiet backdrop give this olive dress its setting. Use the styling direction as a reference for a shoot with your own product.",
    href: "/brands/studio/photography",
    link: "Open Fashion Studio",
  },
  {
    label: "Finished creative",
    position: "50% 50%",
    src: "/home-studio/winter-campaign.webp",
    alt: "Sample winter campaign layout featuring a camel coat on a city street",
    title: "The winter edition.",
    description:
      "Compare the source photograph with an advertising layout. Open the winter preset to change the headline, crop and type yourself.",
    href: "/brands/demo?example=winter",
    link: "Edit the winter campaign",
  },
  {
    label: "Motion preview",
    position: "50% 3%",
    src: "/home-studio/motion-poster.webp",
    alt: "Poster frame from WearBrief’s five-second motion layout",
    title: "Five seconds in motion.",
    description:
      "Play the still-image motion study from WearBrief’s sample collection. Its framing demonstrates a short creative for social placements.",
    href: "/brands/fashion-video-generator",
    link: "Explore fashion video",
    video: true,
  },
] as const;

function StudyImage({
  index,
  large = false,
}: {
  index: number;
  large?: boolean;
}) {
  const study = studies[index];
  return (
    <>
      <Image
        src={study.src}
        alt={study.alt}
        fill
        sizes={
          large
            ? "(max-width: 670px) 90vw, 480px"
            : "(max-width: 640px) 31vw, (max-width: 900px) 23vw, 21vw"
        }
        className={styles.studyImage}
        style={{
          objectPosition: study.position,
          objectFit: large && index === 3 ? "contain" : "cover",
        }}
        fetchPriority={!large && index === 2 ? "high" : undefined}
      />
    </>
  );
}

export default function CampaignReel() {
  const [selected, setSelected] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLAnchorElement | null>(null);
  const study = selected === null ? null : studies[selected];

  useLayoutEffect(() => {
    if (selected !== null && !dialog.current?.open) dialog.current?.showModal();
  }, [selected]);

  function open(event: MouseEvent<HTMLAnchorElement>, index: number) {
    if (
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey ||
      !dialog.current?.showModal
    )
      return;
    event.preventDefault();
    trigger.current = event.currentTarget;
    setSelected(index);
  }
  function move(offset: number) {
    const node = strip.current;
    if (!node) return;
    node.scrollBy({
      left:
        offset *
        ((node.firstElementChild?.getBoundingClientRect().width || 175) + 12),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <div className={styles.reelBlock}>
      <div
        className={styles.reel}
        ref={strip}
        role="group"
        aria-label="Campaign sample gallery"
      >
        {studies.map((item, index) => (
          <a
            href={item.href}
            key={item.label}
            onClick={(event) => open(event, index)}
            aria-haspopup="dialog"
            aria-controls="campaign-study-viewer"
            className={styles.frame}
            aria-label={"View sample: " + item.label}
          >
            <span className={styles.photo}>
              <StudyImage index={index} />
              {"video" in item && (
                <span className={styles.play}>
                  <Play size={17} fill="currentColor" aria-hidden="true" />
                </span>
              )}
            </span>
            <span className={styles.frameCaption}>
              {item.label}
              <ArrowUpRight size={13} aria-hidden="true" />
            </span>
          </a>
        ))}
      </div>
      <div className={styles.reelFoot}>
        <p>
          <span aria-hidden="true" />
          Independent studio samples
        </p>
        <Link href="/brands/demo" prefetch={false}>
          Open sample editor <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
        <div className={styles.reelControls}>
          <button
            type="button"
            onClick={() => move(-1)}
            aria-label="Scroll campaign studies left"
          >
            <ChevronLeft size={19} />
          </button>
          <button
            type="button"
            onClick={() => move(1)}
            aria-label="Scroll campaign studies right"
          >
            <ChevronRight size={19} />
          </button>
        </div>
      </div>
      <dialog
        id="campaign-study-viewer"
        ref={dialog}
        className={styles.viewer}
        aria-labelledby="campaign-study-title"
        onClose={() => {
          setSelected(null);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        {study && selected !== null && (
          <div className={styles.viewerInner}>
            <button
              type="button"
              className={styles.closeViewer}
              aria-label="Close sample"
              onClick={() => dialog.current?.close()}
            >
              <X size={19} />
            </button>
            <div className={styles.viewerVisual}>
              {"video" in study ? (
                <video
                  controls
                  playsInline
                  preload="none"
                  poster={study.src}
                  src="/brands-examples/motion.webm"
                  aria-label="Five-second sample motion layout"
                />
              ) : (
                <StudyImage index={selected} large />
              )}
            </div>
            <div className={styles.viewerCopy}>
              <p className={styles.label}>{study.label} · Sample</p>
              <h2 id="campaign-study-title">{study.title}</h2>
              <p>{study.description}</p>
              <Link
                href={study.href}
                prefetch={false}
                className={styles.viewerAction}
              >
                {study.link}
                <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

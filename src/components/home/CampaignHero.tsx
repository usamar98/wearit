"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Film, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import styles from "./campaign-hero.module.css";

type Frame = {
  src: string;
  alt: string;
  caption: string;
  position?: string;
  landscape?: boolean;
  artwork?: boolean;
};
type Example = {
  title: string;
  source: Frame;
  result: Frame;
  description: string;
  href: string;
  action: string;
  video?: string;
};

const eveningPortrait: Frame = {
  src: "/editorial/holiday-party.webp",
  alt: "A woman wearing a burgundy velvet dress in warm evening light",
  caption: "Burgundy velvet dress",
  position: "50% 22%",
};
const examples: Example[] = [
  {
    title: "The winter edition",
    source: {
      src: "/editorial/winter-edit.webp",
      alt: "A woman in sunglasses and a camel coat outside a city shopfront",
      caption: "Camel coat editorial",
      position: "50% 33%",
      landscape: true,
    },
    result: {
      src: "/home-studio/winter-campaign.webp",
      alt: "The same camel coat portrait in the Winter Edition ad with its own headline and layout",
      caption: "Winter campaign ad",
      artwork: true,
    },
    description: "A street-style photograph becomes a portrait ad. Open the sample to change the headline, adjust the crop and export your own version.",
    href: "/brands/demo?example=winter",
    action: "Edit the winter campaign",
  },
  {
    title: "The cardigan fitting",
    source: {
      src: "/editorial/fitting-before.webp",
      alt: "Reference portrait of a woman in a white T-shirt and jeans",
      caption: "Reference portrait",
    },
    result: {
      src: "/editorial/fitting-after.webp",
      alt: "The same woman and pose in an illustrative try-on of a burgundy buttoned cardigan",
      caption: "Cardigan try-on",
    },
    description: "Compare the same portrait in a T-shirt and a burgundy cardigan. Open the personal fitting room to try a garment with a photo of your own.",
    href: "/try-on",
    action: "Open the fitting room",
  },
  {
    title: "The off-duty edit",
    source: {
      src: "/editorial/off-duty.webp",
      alt: "A model in a dark overcoat, cream knit and tan trousers on a city street",
      caption: "Street-style portrait",
      position: "50% 22%",
    },
    result: {
      src: "/home-studio/street-campaign.webp",
      alt: "A streetwear ad pairing the overcoat photograph with a green panel headed The off-duty edit",
      caption: "Menswear campaign ad",
      artwork: true,
    },
    description: "The layered street look becomes a collection ad. Open the sample to change the crop, headline and campaign layout.",
    href: "/brands/demo?example=street",
    action: "Edit the menswear campaign",
  },
  {
    title: "The evening edit",
    source: eveningPortrait,
    result: {
      src: "/home-studio/evening-campaign.webp",
      alt: "The burgundy dress in a finished Evening Edit ad with a deep green headline panel",
      caption: "Evening campaign ad",
      artwork: true,
    },
    description: "A velvet dress sets the palette for this eveningwear ad. Try the layout in the editor with a different crop or your own collection headline.",
    href: "/brands/demo?example=evening",
    action: "Edit the evening campaign",
  },
  {
    title: "The evening film",
    source: eveningPortrait,
    result: {
      src: "/home-studio/motion-poster.webp",
      alt: "Poster from the five-second vertical film featuring the velvet dress",
      caption: "Five-second fashion film",
      artwork: true,
    },
    description: "Watch the evening portrait in a five-second vertical motion layout for a social campaign.",
    href: "/brands/fashion-video-generator",
    action: "Explore fashion video",
    video: "/brands-examples/motion.webm",
  },
];

// The evening ad and film use the same portrait. Show it once on the source wall.
const sourceExamples = examples.filter((item, index) =>
  examples.findIndex((study) => study.source.src === item.source.src) === index,
);

function FramePhoto({ frame, large = false, featured = false }: {
  frame: Frame;
  large?: boolean;
  featured?: boolean;
}) {
  // A landscape photograph covers a taller card by its height.
  const sizes = frame.landscape
    ? "(max-width: 850px) min(78vw, 490px), (max-width: 1650px) 22vw, 365px"
    : "(max-width: 850px) min(45vw, 280px), (max-width: 1650px) 13vw, 205px";
  return (
    <Image
      src={frame.src}
      alt={frame.alt}
      fill
      sizes={large ? "(max-width: 650px) 44vw, 370px" : sizes}
      className={frame.artwork ? `${styles.photo} ${styles.outputArtwork}` : styles.photo}
      style={{ objectPosition: frame.position }}
      loading={large || featured ? "eager" : undefined}
      fetchPriority={featured ? "high" : undefined}
    />
  );
}

function plainClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}

function FilmPreview({ src, covered }: { src: string; covered: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const clip = video.current;
    if (!clip || covered) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    function syncPlayback() {
      if (!clip) return;
      if (visible && !document.hidden && !reducedMotion.matches) {
        if (!clip.hasAttribute("src")) clip.src = src;
        void clip.play().catch(() => { /* Keep the photograph if autoplay is unavailable. */ });
      } else {
        clip.pause();
        delete clip.dataset.playing;
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= 0.15;
      syncPlayback();
    }, { threshold: 0.15 });
    observer.observe(clip);
    reducedMotion.addEventListener("change", syncPlayback);
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener("change", syncPlayback);
      document.removeEventListener("visibilitychange", syncPlayback);
      clip.pause();
      delete clip.dataset.playing;
    };
  }, [src, covered]);
  return (
    <video ref={video} className={styles.filmPreview} muted playsInline loop preload="none"
      aria-hidden="true" onPlaying={(event) => { event.currentTarget.dataset.playing = ""; }} />
  );
}

export default function CampaignHero() {
  const [example, setExample] = useState<Example | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLAnchorElement>(null);

  useLayoutEffect(() => {
    if (example && !dialog.current?.open) dialog.current?.showModal();
  }, [example]);

  function openExample(event: MouseEvent<HTMLAnchorElement>, selected: Example, originalId: string) {
    if (!plainClick(event) || !dialog.current?.showModal) return;
    event.preventDefault();
    // A pointer can select either repetition. Restore keyboard focus to the accessible original.
    opener.current = document.getElementById(originalId) as HTMLAnchorElement | null;
    setExample(selected);
  }

  function wall(side: "source" | "result") {
    const isSource = side === "source";
    const items = isSource ? sourceExamples : examples;
    const headingId = `hero-${side}-heading`;
    return (
      <section className={`${styles.study} ${isSource ? styles.source : styles.result}`} aria-labelledby={headingId}>
        <h2 id={headingId} className={styles.railLabel}>{isSource ? "Source photos" : "Studio results"}</h2>
        <div className={styles.wallViewport}>
          <div className={styles.wallTrack}>
            {[false, true].map((duplicate) => (
              <div key={duplicate ? "repeat" : "original"} className={styles.wallSet} aria-hidden={duplicate || undefined}>
                {items.map((item, index) => {
                  const frame = item[side];
                  const film = !isSource && item.video;
                  const id = `hero-${side}-card-${index}`;
                  return (
                    <Link
                      key={item.title}
                      id={duplicate ? undefined : id}
                      href={item.href}
                      className={styles.card}
                      prefetch={false}
                      tabIndex={duplicate ? -1 : undefined}
                      aria-label={frame.caption}
                      aria-haspopup="dialog"
                      aria-controls="campaign-study-viewer"
                      onClick={(event) => openExample(event, item, id)}
                    >
                      <span className={styles.imageFrame}>
                        <FramePhoto frame={frame} featured={!duplicate && index === 0} />
                        {film && <>
                          <FilmPreview src={film} covered={example !== null} />
                          <span className={styles.playIcon} aria-hidden="true"><Film size={16} /></span>
                        </>}
                      </span>
                      <span className={styles.cardFoot}>
                        <span className={styles.caption}>{frame.caption}</span>
                        <ArrowUpRight size={13} aria-hidden="true" />
                      </span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.hero} aria-labelledby="studio-home-title">
      <div className={styles.stage}>
        <div className={styles.copy}>
          <p className={styles.kicker}>The AI creative and intelligence platform for fashion brands</p>
          <h1 id="studio-home-title"><span>A fashion campaign</span> <em>from one photo.</em></h1>
          <p className={styles.deck}>Research what shoppers search for and how brands advertise. Turn one garment photo into on-model photography, editable ads and short films.</p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/brands/campaigns" prefetch={false}>Create Your Campaign <ArrowRight size={16} aria-hidden="true" /></Link>
            <Link className={styles.secondary} href="/adradar" prefetch={false}>Explore AdRadar <ArrowUpRight size={16} aria-hidden="true" /></Link>
          </div>
        </div>
        {wall("source")}
        {wall("result")}
      </div>
      <dialog id="campaign-study-viewer" className={styles.viewer} ref={dialog}
        aria-labelledby="campaign-study-title"
        onClose={() => { setExample(null); opener.current?.focus({ preventScroll: true }); }}
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        {example && (
          <div className={styles.viewerInner}>
            <button type="button" className={styles.closeViewer} aria-label="Close sample" onClick={() => dialog.current?.close()}><X size={20} /></button>
            <div className={styles.viewerImages}>
              {[example.source, example.result].map((frame, index) => (
                <figure key={frame.src}>
                  <div className={styles.viewerPhoto}>
                    {index === 1 && example.video
                      ? <video controls playsInline preload="none" poster={frame.src} src={example.video} aria-label="Five-second sample motion layout" />
                      : <FramePhoto frame={frame} large />}
                  </div>
                  <figcaption>{index === 0 ? "Source photo" : "Studio result"}</figcaption>
                </figure>
              ))}
            </div>
            <div className={styles.viewerCopy}>
              <h2 id="campaign-study-title">{example.title}</h2>
              <p>{example.description}</p>
              <Link href={example.href} className={styles.viewerAction} prefetch={false}>{example.action} <ArrowRight size={16} aria-hidden="true" /></Link>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}

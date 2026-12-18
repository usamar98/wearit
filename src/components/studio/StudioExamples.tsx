"use client";
import { useLocale } from "@/components/Locale";

import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ChevronsLeftRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { studioHref } from "@/lib/brands/fashion-studio";
import type { MotionStyle } from "./presets";
import x from "./examples.module.css";

export function Reel({
  name,
  title,
  ad,
}: {
  name: string;
  title: string;
  ad?: MotionStyle["ad"];
}) {
  const { t } = useLocale();
  const movie = useRef<HTMLVideoElement>(null);

  const path = "/studio-films/" + name;
  useEffect(() => {
    const video = movie.current;
    if (!video) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    // Use the playback clock so titles follow the cuts even after a pause
    // or slow connection. A poster with no playback shows the whole ad.
    function syncTitle() {
      if (!video || !ad) return;
      const phase =
        video.paused || video.currentTime >= ad.shopAt
          ? "shop"
          : video.currentTime >= ad.headlineAt
            ? "headline"
            : "opening";
      if (phase !== video.dataset.phase) video.dataset.phase = phase;
    }
    function sync() {
      if (!video) return;
      if (!visible || document.hidden || reduced.matches) {
        video.pause();
        if (reduced.matches && video.hasAttribute("src")) {
          video.removeAttribute("src");
          video.load();
        }
        return;
      }
      if (!video.hasAttribute("src")) video.src = path + ".mp4";
      video.muted = true;
      void video.play().catch(() => {
        // Browser autoplay policies can still require a user gesture.
      });
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting && entry.intersectionRatio >= 0.05;
        sync();
      },
      { threshold: 0.05 },
    );
    const events = ad ? ["playing", "timeupdate", "pause"] : [];
    for (const event of events) video.addEventListener(event, syncTitle);
    observer.observe(video);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      for (const event of events) video.removeEventListener(event, syncTitle);
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
      video.pause();
    };
  }, [path, ad]);
  return (
    <video
      ref={movie}
      autoPlay
      playsInline
      muted
      loop
      preload="none"
      poster={path + ".webp"}
      aria-label={t("{title} · reference film", { title: t(title) })}
    />
  );
}

function TryOn() {
  const { t } = useLocale();
  const [split, setSplit] = useState(42);
  return (
    <div className={x.compare}>
      <Image
        src="/home-studio/ivory-blazer-model.webp"
        alt={t("Ivory blazer styled on a model")}
        fill
        sizes="(max-width:700px) 80vw, 23vw"
      />
      <Image
        src="/home-studio/ivory-blazer-upload.webp"
        alt={t("Original ivory blazer")}
        fill
        sizes="(max-width:700px) 80vw, 23vw"
        style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}
      />
      <div className={x.handle} style={{ left: split + "%" }}>
        <ChevronsLeftRight size={18} />
      </div>
      <span>{t("Product")}</span>
      <span>{t("Try-on")}</span>
      <input
        type="range"
        min="0"
        max="100"
        aria-label={t("Compare product with try-on")}
        aria-valuetext={t("{value}% original product", { value: split })}
        value={split}
        onChange={(e) => setSplit(Number(e.target.value))}
      />
    </div>
  );
}

const examples = [
  {
    id: "try-on",
    title: "On-model try-on",
    preset: "creator",
    description:
      "Slide to compare. Add a garment, choose a model and approve the fit.",
  },
  {
    id: "street",
    title: "Streetwear walk",
    preset: "director-street",
    description:
      "Follow a city walk with a backward tracking shot. Keep the stride in frame.",
  },
  {
    id: "movement",
    title: "Motion control",
    preset: "director-motion",
    description:
      "Upload a short performance to guide the pose, turn and timing.",
  },
  {
    id: "orbit",
    title: "Camera direction",
    preset: "director-editorial",
    description:
      "Choose an orbit, push-in or tilt. Describe when the model should turn.",
  },
];

export function StudioExamples({ workspace }: { workspace: string }) {
  const { t } = useLocale();
  return (
    <section className={x.examples} aria-labelledby="example-title">
      <header>
        <h2 id="example-title">{t("See the techniques")}</h2>
        <p>{t("Illustrative try-on and stock film references")}</p>
      </header>
      <div className={x.grid}>
        {examples.map((item, i) => (
          <article key={item.id}>
            <div className={x.frame}>
              {i === 0 ? <TryOn /> : <Reel name={item.id} title={item.title} />}
            </div>
            <Link
              href={studioHref(
                i === 0 ? "photo" : "video",
                workspace,
                "",
                item.preset,
              )}
              prefetch={false}
              aria-label={t("Use {style} preset", { style: t(item.title) })}
            >
              <h3>
                {t(item.title)}
                <ArrowUpRight size={17} />
              </h3>
              <p>{t(item.description)}</p>
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

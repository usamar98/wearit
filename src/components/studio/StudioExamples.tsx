"use client";

import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, ChevronsLeftRight, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { studioHref } from "@/lib/brands/fashion-studio";
import x from "./examples.module.css";

export function Reel({
  name,
  title,
  hero = false,
}: {
  name: string;
  title: string;
  hero?: boolean;
}) {
  const movie = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [broken, fail] = useState(false);
  const paused = useRef(false);
  const [load, setLoad] = useState(false);
  const path = "/studio-films/" + name;
  useEffect(() => {
    const video = movie.current;
    if (!video) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    let visible = false;
    function sync() {
      if (!video) return;
      if (
        !visible ||
        document.hidden ||
        reduced.matches ||
        saveData ||
        paused.current
      ) {
        video.pause();
        return;
      }
      if (!load) {
        setLoad(true);
        return;
      }
      void video.play().catch(() => {});
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        sync();
      },
      { threshold: 0.05 },
    );
    observer.observe(video);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
      video.pause();
    };
  }, [load]);
  return (
    <>
      <video
        ref={movie}
        playsInline
        muted
        loop
        preload="none"
        src={load ? path + ".mp4" : undefined}
        poster={path + ".webp"}
        aria-label={title + " · reference film"}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => fail(true)}
      />
      {!broken && (
        <button
          type="button"
          className={x.play}
          aria-label={
            (playing ? "Pause " : "Play ") +
            (hero ? "example" : title + " example")
          }
          onClick={() => {
            const el = movie.current;
            if (!el) return;
            paused.current = playing;
            if (playing) el.pause();
            else {
              if (!load) el.src = path + ".mp4";
              void el.play().catch(() => {});
            }
          }}
        >
          {playing ? (
            <Pause size={15} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
        </button>
      )}
    </>
  );
}

function TryOn() {
  const [split, setSplit] = useState(42);
  return (
    <div className={x.compare}>
      <Image
        src="/home-studio/ivory-blazer-model.webp"
        alt="Ivory blazer styled on a model"
        fill
        sizes="(max-width:700px) 80vw, 23vw"
      />
      <Image
        src="/home-studio/ivory-blazer-upload.webp"
        alt="Original ivory blazer"
        fill
        sizes="(max-width:700px) 80vw, 23vw"
        style={{ clipPath: "inset(0 " + (100 - split) + "% 0 0)" }}
      />
      <div className={x.handle} style={{ left: split + "%" }}>
        <ChevronsLeftRight size={18} />
      </div>
      <span>Product</span>
      <span>Try-on</span>
      <input
        type="range"
        min="0"
        max="100"
        aria-label="Compare product with try-on"
        aria-valuetext={split + "% original product"}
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
  return (
    <section className={x.examples} aria-labelledby="example-title">
      <header>
        <h2 id="example-title">See the techniques</h2>
        <p>Illustrative try-on and stock film references</p>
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
              aria-label={"Use " + item.title + " preset"}
            >
              <h3>
                {item.title}
                <ArrowUpRight size={17} />
              </h3>
              <p>{item.description}</p>
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}

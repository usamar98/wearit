"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  FolderOpen,
  Mic,
  Pause,
  Play,
  Plus,
} from "lucide-react";
import {
  studioHref,
  type CreationMode,
  type StudioSession,
} from "@/lib/brands/fashion-studio";
import { presets } from "./presets";
import s from "./studio.module.css";

function Film({ workspace }: { workspace: string }) {
  const film = useRef<HTMLVideoElement>(null);
  const [playing, play] = useState(false);
  const [error, fail] = useState(false);
  useEffect(() => {
    const el = film.current;
    if (!el) return;
    const offscreen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) el.pause();
    });
    offscreen.observe(el);
    return () => offscreen.disconnect();
  }, []);
  return (
    <div className={s.film}>
      <video
        ref={film}
        muted
        playsInline
        loop
        preload="none"
        poster="/home-studio/motion-poster.webp"
        src="/brands-examples/motion.webm"
        aria-hidden
        onPlay={() => play(true)}
        onPause={() => play(false)}
        onError={() => fail(true)}
      />
      <Link
        className={s.story}
        href={studioHref("video", workspace, "", "director")}
        prefetch={false}
      >
        <span className={s.heroIcon}>
          <Clapperboard size={21} />
        </span>
        <h2>AI Video</h2>
        <p>Direct a fashion shoot or animate a photo.</p>
        <span className={s.heroLink}>
          Create video <ArrowUpRight size={16} />
        </span>
      </Link>
      {!error && (
        <button
          type="button"
          aria-label={playing ? "Pause example" : "Play example"}
          className={s.play}
          onClick={() =>
            playing
              ? film.current?.pause()
              : film.current?.play().catch(() => fail(true))
          }
        >
          {playing ? (
            <Pause size={16} fill="currentColor" />
          ) : (
            <Play size={16} fill="currentColor" />
          )}
        </button>
      )}
    </div>
  );
}

function Styles({ workspace }: { workspace: string }) {
  const [mode, setMode] = useState("all");
  const rail = useRef<HTMLDivElement>(null);
  const [{ left, right }, shift] = useState({ left: false, right: true });
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    function update() {
      if (el)
        shift({
          left: el.scrollLeft > 2,
          right: el.scrollWidth - el.scrollLeft > el.clientWidth + 2,
        });
    }
    el.scrollLeft = 0;
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("scroll", update);
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [mode]);
  function scroll(sign: number) {
    const el = rail.current;
    if (el)
      el.scrollBy({
        left: sign * el.clientWidth * 0.84,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
  }
  return (
    <section className={s.presets} aria-labelledby="styles">
      <div className={s.row}>
        <h2 id="styles">Style library</h2>
        <div className={s.filters} role="group" aria-label="Filter styles">
          {[
            ["all", "All"],
            ["photo", "Photo"],
            ["video", "Video"],
          ].map(([key, name]) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className={s.arrows}>
          <button
            type="button"
            aria-label="Previous styles"
            disabled={!left}
            onClick={() => scroll(-1)}
          >
            <ChevronLeft size={17} />
          </button>
          <button
            type="button"
            aria-label="Next styles"
            disabled={!right}
            onClick={() => scroll(1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
      <div className={s.rail} ref={rail}>
        {presets
          .filter((p) => mode === "all" || mode === p.mode)
          .map((p) => (
            <Link
              className={s.tile}
              key={p.id}
              href={studioHref(p.mode, workspace, "", p.id)}
              prefetch={false}
              aria-label={p.label + " · " + p.mode}
            >
              <div className={s.cover}>
                <Image
                  src={p.image}
                  alt=""
                  fill
                  sizes={
                    p.id === "cinema"
                      ? "(max-width: 700px) 90vw, 38vw"
                      : "(max-width: 700px) 45vw, (max-width: 1100px) 24vw, 17vw"
                  }
                  style={{ objectPosition: p.focus }}
                />
                <span className={s.kind}>
                  {p.mode === "photo" ? (
                    <Camera size={15} />
                  ) : (
                    <Play size={12} fill="currentColor" />
                  )}
                </span>
              </div>
              <span className={s.caption}>
                {p.label}
                <ArrowUpRight size={15} />
              </span>
            </Link>
          ))}
      </div>
    </section>
  );
}

export function Explore({ session }: { session: StudioSession }) {
  return (
    <>
      <div className={s.welcome}>
        <h1 className={s.headline}>
          Create with <i>WearBrief.</i>
        </h1>
        <Link
          className={s.dark}
          href={studioHref("campaign", session.workspace)}
        >
          <Plus size={16} />
          Create campaign
        </Link>
      </div>
      <div className={s.heroes}>
        <div className={s.still}>
          <Image
            alt=""
            src="/home-studio/ivory-blazer-model.webp"
            fill
            preload
            sizes="(max-width: 700px) 80vw, 34vw"
          />
          <Link
            className={s.story}
            href={studioHref("photo", session.workspace)}
            prefetch={false}
          >
            <span className={s.heroIcon}>
              <Camera size={21} />
            </span>
            <h2>AI Photography</h2>
            <p>Turn a product into a photoshoot.</p>
            <span className={s.heroLink}>
              Create photo <ArrowUpRight size={16} />
            </span>
          </Link>
        </div>
        <Film workspace={session.workspace} />
        <div className={s.still + " " + s.creatorCard}>
          <Image
            alt=""
            src="/studio-scroll/knit-interior.webp"
            fill
            loading="eager"
            sizes="(max-width: 700px) 80vw, 30vw"
          />
          <Link
            className={s.story}
            href={studioHref("ugc", session.workspace)}
            prefetch={false}
          >
            <span className={s.heroIcon}>
              <Mic size={21} />
            </span>
            <h2>UGC Ads</h2>
            <p>Creator try-ons with speech and subtitles.</p>
            <span className={s.heroLink}>
              Create ad <ArrowUpRight size={16} />
            </span>
          </Link>
        </div>
      </div>
      <Styles workspace={session.workspace} />
      {session.signedIn && session.projects.length > 0 && (
        <ProjectShelf session={session} />
      )}
    </>
  );
}

export function ProjectShelf({
  session,
  page,
  mode,
  preset,
}: {
  session: StudioSession;
  page?: number;
  mode?: CreationMode;
  preset?: string;
}) {
  const { signedIn, workspace, projects, more } = session;
  const link = studioHref("projects", workspace);
  const next = studioHref("campaign", workspace);
  return (
    <section className={s.shelf} aria-label="Projects">
      <div className={s.row}>
        {page ? (
          <h1 className={s.headline}>My projects</h1>
        ) : (
          <h2>
            {mode === "video" ? "Use a project photo" : "Recent projects"}
          </h2>
        )}
        {page ? (
          <Link className={s.dark} href={next}>
            <Plus size={16} />
            New project
          </Link>
        ) : (
          <Link className={s.seeAll} href={link}>
            View all <ArrowRight size={15} />
          </Link>
        )}
      </div>
      {!projects.length && !session.unavailable && (
        <div className={s.empty}>
          <FolderOpen size={31} />
          <h2>
            {page && page > 1 ? "No more projects" : "Your shoots in one place"}
          </h2>
          <p>
            {signedIn
              ? "Each product gets its own project with all your photos and videos."
              : "Log in to access your saved photos, videos and works in progress."}
          </p>
          <Link
            className={s.dark}
            href={signedIn ? next : "/login?next=" + encodeURIComponent(link)}
          >
            {signedIn ? "Create campaign" : "Log in to My projects"}
          </Link>
        </div>
      )}
      <div className={s.projectGrid}>
        {projects.map((p) => (
          <div key={p.id} className={s.tile}>
            <Link
              href={studioHref(mode || "campaign", workspace, p.id, preset)}
              prefetch={false}
            >
              <div className={s.cover}>
                {p.cover ? (
                  <Image
                    src={
                      "/api/brands/assets/" +
                      p.cover +
                      "?workspace=" +
                      workspace
                    }
                    unoptimized
                    alt=""
                    fill
                  />
                ) : (
                  <FolderOpen size={22} />
                )}
              </div>
              <span className={s.caption}>
                <span>{p.name}</span>
                <ArrowUpRight size={16} />
              </span>
            </Link>
            {!mode && (
              <div className={s.quick}>
                <Link
                  href={studioHref("photo", workspace, p.id)}
                  prefetch={false}
                  aria-label={"Photos for " + p.name}
                >
                  <Camera size={14} />
                  Photos
                </Link>
                <Link
                  href={studioHref("video", workspace, p.id)}
                  prefetch={false}
                  aria-label={"Videos for " + p.name}
                >
                  <Clapperboard size={14} />
                  Videos
                </Link>
                <Link
                  href={studioHref("ugc", workspace, p.id)}
                  prefetch={false}
                  aria-label={"UGC ads for " + p.name}
                >
                  <Mic size={14} />
                  UGC
                </Link>
              </div>
            )}
          </div>
        ))}
      </div>
      {page && (page > 1 || more) && (
        <div className={s.pager}>
          {page > 1 && (
            <Link
              href={studioHref("projects", workspace, "", "", "", page - 1)}
            >
              <ArrowLeft size={16} /> Previous
            </Link>
          )}
          {more && (
            <Link
              href={studioHref("projects", workspace, "", "", "", page + 1)}
            >
              Next <ArrowRight size={16} />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

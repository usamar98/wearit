"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  ShoppingBag,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Campaign } from "@/lib/campaigns";
import { brand } from "@/lib/site";
import type { HeroLook } from "@/lib/upcoming-occasions";

const motionQuery = "(prefers-reduced-motion: reduce)";
const prefersRotation = () => !window.matchMedia(motionQuery).matches;
const serverRotation = () => false;

function subscribeToMotion(update: () => void) {
  const preference = window.matchMedia(motionQuery);
  preference.addEventListener("change", update);
  return () => preference.removeEventListener("change", update);
}

function EventCarousel({ looks }: { looks: HeroLook[] }) {
  const [index, setIndex] = useState(0);
  const [rotation, setRotation] = useState<boolean | null>(null);
  const [hovered, setHovered] = useState(false);
  const systemRotation = useSyncExternalStore(
    subscribeToMotion,
    prefersRotation,
    serverRotation,
  );
  const playing = rotation ?? systemRotation;
  const carousel = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const story = looks[index];

  useEffect(() => {
    const element = carousel.current;
    if (!element || !playing || hovered) return;

    let timer: number | undefined;
    let onScreen = false;
    function updateTimer() {
      window.clearInterval(timer);
      if (!onScreen || document.hidden) return;
      timer = window.setInterval(
        () => setIndex((current) => (current + 1) % looks.length),
        7000,
      );
    }
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      updateTimer();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", updateTimer);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", updateTimer);
      window.clearInterval(timer);
    };
  }, [playing, hovered, looks.length]);

  function step(offset: number) {
    setRotation(false);
    setIndex((current) => (current + offset + looks.length) % looks.length);
  }

  return (
    <div
      className="hero-photo"
      role="region"
      aria-label="Event outfit inspiration"
      aria-roledescription="carousel"
      ref={carousel}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={(event) => {
        if (event.target.matches(":focus-visible")) setRotation(false);
      }}
    >
      {looks.map((look, position) => (
        <div
          key={look.name}
          className="hero-slide"
          role="group"
          aria-roledescription="slide"
          aria-label={`${position + 1} of ${looks.length}, ${look.name}`}
          aria-hidden={position !== index}
        >
          <Image
            src={look.photo.src}
            alt={look.photo.alt}
            fill
            sizes="(max-width: 760px) calc(100vw - 2rem), (min-width: 1668px) 800px, 48vw"
            loading="lazy"
          />
        </div>
      ))}
      <button
        className="hero-play"
        aria-label={playing ? "Pause slideshow" : "Play slideshow"}
        onClick={() => {
          setRotation(!playing);
          setHovered(false);
        }}
      >
        {playing ? <Pause size={17} /> : <Play size={17} />}
      </button>
      <div className="hero-caption">
        <div aria-live={playing ? "off" : "polite"} aria-atomic="true">
          <span className="hero-look-count">
            <span className={story.date ? "dated-look-index" : undefined}>
              Look {String(index + 1).padStart(2, "0")} /{" "}
              {String(looks.length).padStart(2, "0")}{story.date && " · "}
            </span>
            {story.date && (
              <time dateTime={story.date}>{story.displayDate}</time>
            )}
          </span>
          <button
            className="look-caption"
            aria-label={"See styling notes for " + story.name}
            onClick={() => {
              setRotation(false);
              dialog.current?.showModal();
            }}
          >
            {story.name} <ArrowUpRight size={20} aria-hidden="true" />
          </button>
        </div>
        <button
          className="hero-shop-look"
          type="submit"
          form="home-outfit-planner"
          name="look"
          value={story.id}
        >
          <ShoppingBag size={16} aria-hidden="true" />
          Shop this look
        </button>
        <div className="slide-controls">
          <button aria-label="Previous editorial look" onClick={() => step(-1)}>
            <ChevronLeft size={19} />
          </button>
          <button aria-label="Next editorial look" onClick={() => step(1)}>
            <ChevronRight size={19} />
          </button>
        </div>
      </div>
      <dialog
        className="look-dialog"
        ref={dialog}
        aria-labelledby="look-title"
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="dialog-layout">
          <Image
            src={story.photo.src}
            alt={story.photo.alt}
            width={448}
            height={560}
            sizes="(max-width: 600px) 240px, 360px"
          />
          <div className="dialog-in">
            <button
              className="dialog-close"
              aria-label="Close styling notes"
              onClick={() => dialog.current?.close()}
            >
              <X size={20} />
            </button>
            <p className="eyebrow">Styling notes</p>
            <h2 id="look-title">{story.name}</h2>
            <p>{story.note}</p>
            <h3>Search the pieces</h3>
            <div className="piece-links">
              {story.pieces.map((piece) => (
                <Link key={piece} href={"/discover?q=" + encodeURIComponent(piece)}>
                  {piece}
                  <ChevronRight size={16} />
                </Link>
              ))}
            </div>
            <small>
              AI-generated outfit inspiration. Retailer results are retrieved when
              you search.
            </small>
          </div>
        </div>
      </dialog>
    </div>
  );
}

export function EditorialHero({
  campaign,
  looks,
  heading: Heading = "h2",
}: {
  campaign: Campaign;
  looks: HeroLook[];
  heading?: "h1" | "h2";
}) {
  return (
    <section className="editorial-hero" aria-label={`The ${brand} style journal`}>
      <div className="hero-copy">
        <p className="kicker">
          <span />
          Personal {brand} <b>/</b> {campaign.edition}
        </p>
        <Heading>
          Outfit ideas for <i>your next event.</i>
        </Heading>
        <p className="hero-deck">
          From garden weddings to birthday dinners, build a look around the
          clothes you own and a budget that fits.
        </p>
        <form
          id="home-outfit-planner"
          className="home-budget"
          action="/builder"
          method="get"
        >
          <label htmlFor="home-budget">My outfit budget (USD)</label>
          <div className="home-budget-controls">
            <div className="home-budget-amount">
              <span aria-hidden="true">$</span>
              <input
                id="home-budget"
                name="budget"
                type="number"
                min="0"
                max="100000"
                step="0.01"
                inputMode="decimal"
                defaultValue="75"
                required
              />
            </div>
            <button className="button" type="submit">
              Plan my outfit <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
          <small>Free to plan. Use it without an account.</small>
        </form>
        <a className="hero-calendar-link" href="#upcoming-occasions">
          Browse upcoming occasions <ArrowDown size={14} aria-hidden="true" />
        </a>
      </div>
      <EventCarousel key={looks[0].date} looks={looks} />
    </section>
  );
}

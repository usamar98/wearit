"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Layers2,
  Plus,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { editorialStories } from "@/lib/editorial";
import type { Campaign } from "@/lib/campaigns";

export function EditorialHero({ campaign }: { campaign: Campaign }) {
  const [index, setIndex] = useState<number>(campaign.firstStory);
  const dialog = useRef<HTMLDialogElement>(null);
  const story = editorialStories[index];
  const step = (offset: number) =>
    setIndex(
      (index + offset + editorialStories.length) % editorialStories.length,
    );
  return (
    <section className="editorial-hero" aria-label="The WearIt style journal">
      <div className="hero-copy">
        <p className="kicker">
          <span />
          {campaign.journal} <b>/</b> {campaign.edition}
        </p>
        <h1>
          Outfit ideas for <i>your next event.</i>
        </h1>
        <p className="hero-deck">
          Start with a piece you love. Plan what to wear around it and set a
          budget for the clothes you still need.
        </p>
        <form className="home-budget" action="/builder" method="get">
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
      <figure className={"hero-photo story-" + index}>
        <Image
          key={story.image}
          src={"/editorial/" + story.image + ".webp"}
          alt={story.alt}
          fill
          preload={index === campaign.firstStory}
          fetchPriority={index === campaign.firstStory ? "high" : "auto"}
          sizes="(max-width: 760px) 100vw, 52vw"
        />
        <button
          className="look-pin"
          aria-label={"See styling notes for " + story.name}
          onClick={() => dialog.current?.showModal()}
        >
          <Plus size={20} />
        </button>
        <figcaption>
          <button
            className="look-caption"
            onClick={() => dialog.current?.showModal()}
          >
            <span>
              <Layers2 size={13} /> {story.season}
            </span>
            <strong>{story.name}</strong>
          </button>
          <div className="slide-controls">
            <button
              aria-label="Previous editorial look"
              onClick={() => step(-1)}
            >
              <ChevronLeft size={17} />
            </button>
            <span aria-live="polite">0{index + 1} / 03</span>
            <button aria-label="Next editorial look" onClick={() => step(1)}>
              <ChevronRight size={17} />
            </button>
          </div>
        </figcaption>
      </figure>
      <dialog
        className="look-dialog"
        ref={dialog}
        aria-labelledby="look-title"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="dialog-in">
          <button
            className="dialog-close"
            aria-label="Close styling notes"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
          <p className="eyebrow">Editorial look notes</p>
          <h2 id="look-title">{story.name}</h2>
          <p>{story.note}</p>
          <h3>Search the pieces</h3>
          <div className="piece-links">
            {story.pieces.map((p) => (
              <Link key={p} href={"/discover?q=" + encodeURIComponent(p)}>
                {p}
                <ChevronRight size={16} />
              </Link>
            ))}
          </div>
          <small>
            AI-generated styling illustration. Retailer results are retrieved
            when you search.
          </small>
        </div>
      </dialog>
    </section>
  );
}

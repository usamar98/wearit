"use client";
import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  Plus,
  Upload,
  CalendarDays,
  Calculator,
  Check,
} from "lucide-react";
import { examples, sample, total, usd } from "@/lib/outfits/model";
import { Tile } from "./Tile";
export function Landing() {
  const [index, setIndex] = useState(0);
  const look = sample(index, ""),
    photo = examples[index],
    t = total(look);
  const href = "/create?example=" + index;
  return (
    <div className="wb-home">
      <section className="wb-wrap wb-hero">
        <div className="wb-copy">
          <p className="wb-label">
            <span />
            Personal outfit planner
          </p>
          <h1>
            Get the look.
            <br />
            <i>
              Stay within
              <br /> budget.
            </i>
          </h1>
          <p>
            Start with a photo or an occasion. Keep the pieces you own and shop
            only what you need.
          </p>
          <div className="wb-actions">
            <Link href="/create?start=photo" className="wb-btn">
              <Upload size={18} />
              Upload an outfit
            </Link>
            <Link href="/create" className="wb-btn ghost">
              <CalendarDays size={17} />
              Plan by occasion
            </Link>
          </div>
          <Link href="/outfit-budget-calculator" className="wb-small-link">
            <Calculator size={15} />
            Calculate my outfit budget
            <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="wb-cover" aria-label="Sample outfits" role="region">
          <div className="wb-poster">
            <Image
              key={index}
              alt={photo.alt}
              src={photo.image}
              fill
              sizes="(max-width: 800px) 90vw, 575px"
              loading="eager"
              fetchPriority="high"
            />
            <div className="wb-index">
              0{index + 1} <span /> 04
            </div>
            <div className="wb-caption">
              <Link href={href} aria-live="polite">
                <small>Sample look · {usd(t.items)}</small>
                <span>
                  {photo.title} <ArrowUpRight />
                </span>
              </Link>
              <div>
                <button
                  aria-label="Previous outfit"
                  onClick={() => setIndex((index + 3) % 4)}
                >
                  <ArrowLeft size={18} />
                </button>
                <button
                  aria-label="Next outfit"
                  onClick={() => setIndex((index + 1) % 4)}
                >
                  <ArrowRight size={18} />
                </button>
              </div>
            </div>
          </div>
          <Link
            href={href}
            className="wb-stack"
            aria-label={"Explore the " + photo.title + " sample"}
          >
            {look.pieces.map(({ item, owned }) => (
              <span key={item.name}>
                <Tile item={item} />
                <small>
                  {owned ? (
                    <>
                      <Check size={12} />
                      Owned
                    </>
                  ) : (
                    usd(item.cents)
                  )}
                </small>
              </span>
            ))}
          </Link>
        </div>
      </section>
      <section className="wb-occasion">
        <div className="wb-wrap">
          <div className="wb-split">
            <h2>
              Dress for <i>the occasion.</i>
            </h2>
            <Link href="/create" className="wb-small-link">
              Plan your own <ArrowRight size={17} />
            </Link>
          </div>
          <div className="wb-grid">
            {[1, 0, 2, 3].map((i) => (
              <Link key={i} className="wb-card" href={"/create?example=" + i}>
                <div>
                  <Image
                    fill
                    src={examples[i].image}
                    sizes="(max-width: 760px) 45vw, 310px"
                    alt={examples[i].alt}
                  />
                  <span>
                    <ArrowUpRight size={19} />
                  </span>
                </div>
                <h3>{examples[i].title}</h3>
                <small>
                  Example · {usd(total(sample(i, "")).items)} to buy
                </small>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="wb-wrap wb-qa">
        <h2>
          A few <i>details.</i>
        </h2>
        <div>
          {[
            [
              "What can I do for free?",
              "Plan your first look, set a spending limit, change a piece and download your shopping list. No account is needed. Save looks on this device or sign in to sync.",
            ],
            [
              "How does the budget work?",
              "Set aside a buffer for tax and shipping. Mark pieces you already own to remove them from your shopping total. Check the final total with each store.",
            ],
            [
              "Can I use a photo?",
              "Choose a photo you have permission to use. Where photo analysis is available, you can review the estimated cost of each piece before searching for matches. You can also build a list by hand.",
            ],
            [
              "Are these actual store prices?",
              "Examples use illustrative prices. Store results show the source and time checked. Verify your size, availability and arrival date at checkout.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={17} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}

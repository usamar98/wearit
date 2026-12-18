"use client";
import { useState } from "react";
import { ArrowRight, Bookmark, Shirt, Trash2, CloudUpload } from "lucide-react";
import Link from "next/link";
import { type Draft, usd, total } from "@/lib/outfits/model";
import { Tile } from "./Tile";
import { stash, useLibrary, note, exportList } from "./library";
export function Saved() {
  const lib = useLibrary();
  const [tab, setTab] = useState("My outfits"),
    [message, notify] = useState("");
  const pieces = Array.from(
    new Map(
      lib.looks.flatMap((d) =>
        d.pieces.flatMap((p, i) =>
          p.owned
            ? [
                [
                  p.item.name,
                  { piece: p, href: "/create?saved=" + d.id + "&piece=" + i },
                ] as const,
              ]
            : [],
        ),
      ),
    ).values(),
  );
  async function apply(fn: () => Promise<void>, success: string) {
    try {
      await fn();
      notify(success);
    } catch (e) {
      notify(note(e));
    }
  }
  return (
    <div className="wb-wrap wb-page">
      <div className="wb-split">
        <h1>
          Saved <i>looks.</i>
        </h1>
        <Link href="/create" className="wb-btn">
          Create a look <ArrowRight size={17} />
        </Link>
      </div>
      <div className="wb-tabs">
        {["My outfits", "My clothes"].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {lib.testing && (
        <p className="wb-text">
          Admin testing · Test saves and the last six test passes are separate
          from your account purchases.{" "}
          <Link className="wb-link" href="/account">
            Manage testing
          </Link>
        </p>
      )}
      {lib.loaded && !lib.signed && (
        <p className="wb-text">
          Device saves stay in this browser.{" "}
          <Link href="/login?next=/saved">Sign in to sync your looks</Link>.
        </p>
      )}
      <p className="wb-text" role="status">
        {message || lib.message}
      </p>
      {!lib.loaded ? (
        <p>Opening your looks…</p>
      ) : tab === "My clothes" ? (
        <div className="wb-grid">
          {pieces.map(({ piece: p, href }) => (
            <div key={p.item.name} className="wb-box">
              <Tile item={p.item} />
              <strong>{p.item.name}</strong>
              <Link className="wb-small-link" href={href}>
                Use in a new look <ArrowRight size={14} />
              </Link>
            </div>
          ))}
          {!pieces.length && (
            <div>
              <Shirt />
              <p>
                Mark a piece “I own this” and save its look to keep it here.
              </p>
            </div>
          )}
        </div>
      ) : (
        <>
          {lib.orders.map((order) => (
            <Link
              key={order.id}
              className="wb-small-link"
              href={
                (order.testing ? "/create?testPass=" : "/create?pass=") +
                order.id
              }
            >
              {order.testing ? "Open test pass" : "Open Look Pass"} ·{" "}
              {new Date(
                order.testing ? order.created : order.paid_at,
              ).toLocaleDateString("en-US")}{" "}
              <ArrowRight size={14} />
            </Link>
          ))}
          {!lib.looks.length ? (
            <section className="wb-box wb-empty">
              <Bookmark />
              <h2>Your next outfit starts here.</h2>
              <p>Save a look to keep its shopping list and budget together.</p>
              <Link href="/create?example=0" className="wb-small-link">
                Explore a sample look →
              </Link>
            </section>
          ) : (
            <div className="wb-saved">
              {lib.looks.map((d: Draft) => {
                const synced = lib.cloud.some((l) => l.id === d.id),
                  t = total(d);
                return (
                  <article className="wb-box" key={d.id}>
                    <Link
                      href={"/create?saved=" + d.id}
                      onClick={() => {
                        if (!synced) stash(d);
                      }}
                    >
                      <div className="wb-mini">
                        {d.pieces.slice(0, 4).map((p, i) => (
                          <Tile item={p.item} key={i} />
                        ))}
                      </div>
                      <h2>{d.title}</h2>
                      <p className="wb-text">
                        {t.unknown
                          ? "Missing prices"
                          : usd(t.items) + " in items"}{" "}
                        · {synced ? "Account" : "This device"}
                      </p>
                    </Link>
                    <div className="wb-split">
                      <button className="wb-link" onClick={() => exportList(d)}>
                        Download list
                      </button>
                      {lib.signed && !synced && (
                        <button
                          className="wb-small-link"
                          onClick={() =>
                            apply(() => lib.save(d), "Synced to your account.")
                          }
                        >
                          <CloudUpload size={15} />
                          Sync
                        </button>
                      )}
                      <button
                        aria-label={"Remove " + d.title}
                        className="wb-icon"
                        onClick={() => {
                          if (confirm("Remove this saved look?"))
                            void apply(() => lib.remove(d), "Look removed.");
                        }}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

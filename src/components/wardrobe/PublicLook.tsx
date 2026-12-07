"use client";
/* eslint-disable @next/next/no-img-element -- Private media, transient previews and third-party thumbnails load directly without the Next image cache. */
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { priceSummary, type Product } from "@/lib/wardrobe/rules";
import { message, postJson } from "./client";
type PublicData = {
  kind: "look" | "poll";
  looks: { name: string; image: string | null; products: Product[] }[];
  options: { id: string; count: number }[];
};
export default function PublicLook({
  initial,
  token,
}: {
  initial: PublicData;
  token: string;
}) {
  const [data, setData] = useState(initial);
  const [notice, setNotice] = useState("");
  const [voted, setVoted] = useState(false);
  const [busy, setBusy] = useState(false);
  const votes = data.options.reduce((sum, opt) => sum + opt.count, 0);
  async function report(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/account/report", {
        method: "POST",
        body: new FormData(event.currentTarget),
        mode: "same-origin",
        referrer: "/",
        referrerPolicy: "same-origin",
      });
      if (!response.ok) throw new Error("Your report could not be submitted.");
      setNotice("Your report was received.");
    } catch (error) {
      setNotice(message(error));
    } finally {
      setBusy(false);
    }
  }
  async function vote(option: string) {
    if (busy || voted) return;
    setBusy(true);
    try {
      const result = await postJson<PublicData & { recorded: boolean }>(
        "/api/shares/" + token + "/vote",
        { option },
      );
      setData(result);
      setVoted(true);
      setNotice(
        result.recorded
          ? "Your vote has been counted."
          : "You have already voted in this poll.",
      );
    } catch (e) {
      setNotice(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="page-shell room-page">
      <header className="room-heading">
        <p className="eyebrow">
          {data.kind === "poll" ? "OUTFIT VOTE" : "SHARED COLLECTION"}
        </p>
        <h1>
          {data.kind === "poll"
            ? "Which look would you pick?"
            : data.looks[0].name}
        </h1>
      </header>
      <div className={"room-public " + (data.kind === "poll" ? "is-poll" : "")}>
        {data.looks.map((look, i) => (
          <article key={i}>
            {look.image && (
              <img
                className="room-public-image"
                src={look.image}
                alt={look.name + " fitting"}
              />
            )}
            {data.kind === "poll" && <h2>{look.name}</h2>}
            <div className="room-public-items">
              {look.products.map((p, n) => (
                <div key={n}>
                  {p.image && (
                    <img
                      src={p.image}
                      alt=""
                      referrerPolicy="no-referrer"
                      loading="lazy"
                    />
                  )}
                  <span>
                    {p.url ? (
                      <a href={p.url} target="_blank" rel="noreferrer">
                        {p.title}
                      </a>
                    ) : (
                      p.title
                    )}
                    <small>
                      {p.merchant} {priceSummary([p])}
                    </small>
                  </span>
                </div>
              ))}
            </div>
            {priceSummary(look.products) && (
              <p>
                Reported product total{" "}
                <strong>{priceSummary(look.products)}</strong>
              </p>
            )}
            {data.kind === "poll" && (
              <div>
                <button
                  className="button secondary"
                  disabled={busy || voted}
                  onClick={() => vote(data.options[i].id)}
                >
                  Vote for this look
                </button>
                <p>
                  {votes
                    ? Math.round((100 * data.options[i].count) / votes)
                    : 0}
                  % of votes
                </p>
              </div>
            )}
          </article>
        ))}
      </div>
      {notice && (
        <p role="status" className="room-notice">
          {notice}
        </p>
      )}
      <div className="room-actions">
        <Link className="button" href="/try-on?utm_source=shared-look">
          Create your own look
        </Link>
        <form method="POST" action="/api/account/report" onSubmit={report}>
          <input type="hidden" name="token" value={token} />
          <button className="room-link" disabled={busy}>Report this look</button>
        </form>
      </div>
    </section>
  );
}

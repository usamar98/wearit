"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { type Draft, usd, total, draftSchema } from "@/lib/outfits/model";
import { api, exportList, event, note } from "./library";
import { Tile } from "./Tile";
type Job = { id: string; state: string; garment: string; started_at: string };
type Order = { looks: Draft[]; previews: Job[] };
const wait = (duration: number) => new Promise((r) => setTimeout(r, duration));
export function Pass({ id }: { id: string }) {
  const [order, setOrder] = useState<Order>(),
    [message, notify] = useState("Confirming your payment…"),
    [active, choose] = useState(0);
  const [piece, pick] = useState(0),
    [image, show] = useState(""),
    [busy, setBusy] = useState(false);
  const [shown, selected] = useState("");
  const look = order?.looks[active];
  const titles = ["Original", "Alternative 1", "Alternative 2"];
  function selectLook(index: number, d: Draft) {
    choose(index);
    pick(d.pieces.findIndex((p) => p.item.fitting && p.item.image && !p.owned));
    show("");
    notify("");
  }
  useEffect(() => {
    let alive = true;
    async function open() {
      try {
        for (let i = 0; i < 12 && alive; i++) {
          const r = await api("pass?id=" + encodeURIComponent(id));
          if (!alive) return;
          if (r.status === "paid") {
            const looks = draftSchema.array().parse(r.looks);
            pick(
              looks[0].pieces.findIndex(
                (p) => p.item.fitting && p.item.image && !p.owned,
              ),
            );
            setOrder({ looks, previews: r.previews });
            notify("");
            return;
          }
          if (r.status === "refunded")
            throw Error("This Look Pass was refunded.");
          await wait(2000);
        }
        if (alive)
          notify(
            "Payment is still being confirmed. Check Saved looks or contact support before paying again.",
          );
      } catch (e) {
        if (alive) notify(note(e));
      }
    }
    void open();
    return () => {
      alive = false;
    };
  }, [id]);
  async function preview(job: string, upload?: FormData, remove = false) {
    setBusy(true);
    show("");
    notify(remove ? "Removing preview…" : "Preparing your preview…");
    try {
      for (let n = 0; n < 25; n++) {
        const body = n === 0 && upload ? upload : new FormData();
        body.set("pass", id);
        body.set("id", job);
        body.set("look", String(active));
        body.set("piece", String(piece));
        body.set(
          "action",
          remove ? "delete" : n === 0 && upload ? "submit" : "poll",
        );
        const r = await api("preview", body);
        if (r.state === "ready") {
          show(r.image);
          selected(job);
          notify("Download now. The preview is temporary.");
          if (upload) event("preview");
          return;
        }
        if (r.state === "deleted") {
          notify("Preview removed from WearBrief.");
          return;
        }
        if (r.state === "expired") {
          notify("The provider’s temporary image expired.");
          return;
        }
        if (r.state === "failed") {
          notify(
            "This preview failed. You can retry without losing a preview.",
          );
          return;
        }
        await wait(2500);
      }
      notify(
        "Your preview is still processing. Reopen it here to check progress.",
      );
    } catch (e) {
      notify(note(e));
    } finally {
      try {
        const r = await api("pass?id=" + encodeURIComponent(id));
        if (r.status === "paid") setOrder(r);
      } catch {}
      setBusy(false);
    }
  }
  if (!look || !order)
    return (
      <section className="wb-wrap wb-page">
        <h1>Look Pass</h1>
        <p role="status">{message}</p>
        <Link className="wb-small-link" href="/saved">
          Saved looks
        </Link>
        <Link href="/contact">Contact support</Link>
      </section>
    );
  return (
    <div className="wb-wrap wb-page">
      <p className="wb-label">Your Look Pass · {look.title}</p>
      <h1>
        Compare <i>your looks.</i>
      </h1>
      <div className="wb-pass-picker" role="group" aria-label="Compare outfits">
        {order.looks.map((d, index) => (
          <button
            key={index}
            disabled={busy}
            aria-pressed={active === index}
            onClick={() => selectLook(index, d)}
          >
            {titles[index]}
            <strong>{usd(total(d).items + total(d).shipping)}</strong>
          </button>
        ))}
      </div>
      <div className="wb-pass-grid">
        {order.looks.map((d, index) => (
          <div className="wb-box" key={index} data-selected={index === active}>
            <h2>{titles[index]}</h2>
            {d.pieces.map((p, i) => (
              <div
                className="wb-row"
                key={i}
                data-garment={!!p.item.fitting && !p.owned}
              >
                <Tile item={p.item} />
                <div>
                  {p.owned ? (
                    p.item.name
                  ) : (
                    <a
                      className="wb-link"
                      href={p.item.url}
                      rel="noopener noreferrer"
                      target="_blank"
                      onClick={() => event("retailer")}
                    >
                      {p.item.name} ↗
                    </a>
                  )}
                  <small>
                    {p.owned
                      ? "Owned"
                      : p.item.merchant +
                        " · " +
                        p.item.size +
                        " · " +
                        usd(p.item.cents)}
                  </small>
                </div>
              </div>
            ))}
            <strong>
              {usd(total(d).items + total(d).shipping)} with delivery
            </strong>
            <button className="wb-link" onClick={() => exportList(d)}>
              Download list
            </button>
            <button
              className="wb-btn"
              disabled={busy}
              aria-pressed={active === index}
              onClick={() => selectLook(index, d)}
            >
              {active === index ? "Selected" : "Select for try-on"}
            </button>
          </div>
        ))}
      </div>
      <p className="wb-text">
        USD prices at purchase, before tax. Confirm current size availability
        and delivery with each store.
      </p>
      <div className="wb-columns">
        <section className="wb-box">
          <h2>Try a piece on</h2>
          <p className="wb-text">
            Two previews per pass. These simulate appearance and cannot confirm
            sizing.
          </p>
          {order.previews.map((job) => (
            <div key={job.id} className="wb-split">
              <span>{job.garment}</span>
              {job.state === "deleted" ? (
                <small>Removed</small>
              ) : (
                <button
                  className="wb-link"
                  disabled={busy}
                  onClick={() => preview(job.id)}
                >
                  {job.state === "ready" ? "View preview" : "Check progress"}
                </button>
              )}
            </div>
          ))}
          {order.previews.length < 2 && (
            <form
              key={active}
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                e.currentTarget.reset();
                void preview(crypto.randomUUID(), form);
              }}
            >
              <label>
                Garment
                <select
                  value={piece}
                  onChange={(e) => pick(Number(e.target.value))}
                >
                  {look.pieces.map((p, i) =>
                    p.item.fitting && p.item.image && !p.owned ? (
                      <option value={i} key={i}>
                        {p.item.name}
                      </option>
                    ) : null,
                  )}
                </select>
              </label>
              <label>
                Your portrait
                <input
                  name="photo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  required
                />
                <small>JPG, PNG or WebP · 3 MB max</small>
              </label>
              <label className="wb-check">
                <input required type="checkbox" value="yes" name="consent" />I
                agree to send my photo to fal for this preview. WearBrief keeps
                no photo copy and requests one-hour media expiry.{" "}
                <Link href="/privacy">Privacy</Link>
              </label>
              <button disabled={busy} className="wb-btn">
                Use one preview
              </button>
            </form>
          )}
          <p role="status">{message}</p>
        </section>
        {image && (
          <div className="wb-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt="Your AI garment preview" />
            <div className="wb-split">
              <a
                href={image}
                download="WearBrief-preview.jpg"
                className="wb-link"
              >
                Download preview
              </a>
              <button
                className="wb-link"
                disabled={busy}
                onClick={() => preview(shown, undefined, true)}
              >
                Remove preview
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

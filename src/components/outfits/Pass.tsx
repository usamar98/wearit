"use client";
import { useLocale } from "@/components/Locale";
import { useEffect, useState } from "react";
import Link from "next/link";
import { type Draft, usd, total, draftSchema } from "@/lib/outfits/model";
import { api, exportList, event, note } from "./library";
import { Tile } from "./Tile";
type Job = { id: string; state: string; garment: string; started_at: string };
type Order = {
  looks: Draft[];
  previews: Job[];
  sample?: boolean;
  fitting?: boolean;
};
const wait = (duration: number) => new Promise((r) => setTimeout(r, duration));
export function Pass({
  id,
  testing = false,
}: {
  id: string;
  testing?: boolean;
}) {
  const { t: tr } = useLocale();
  const endpoint =
    "pass?id=" + encodeURIComponent(id) + (testing ? "&testing=1" : "");
  const status = testing ? "testing" : "paid";
  const [order, setOrder] = useState<Order>(),
    [message, notify] = useState(
      testing ? "Opening free test pass…" : "Confirming your payment…",
    ),
    [active, choose] = useState(0);
  const [piece, pick] = useState(0),
    [image, show] = useState(""),
    [busy, setBusy] = useState(false);
  const [shown, selected] = useState("");
  const look = order?.looks[active];
  const titles = ["Original", "Alternative 1", "Alternative 2"];
  function selectLook(index: number, d: Draft) {
    choose(index);
    pick(
      d.pieces.findIndex(
        (p) => p.item.fitting && (p.item.image || order?.sample) && !p.owned,
      ),
    );
    show("");
    notify("");
  }
  useEffect(() => {
    let alive = true;
    async function open() {
      try {
        for (let i = 0; i < 12 && alive; i++) {
          const r = await api(endpoint);
          if (!alive) return;
          if (r.status === status) {
            const looks = draftSchema.array().parse(r.looks);
            pick(
              looks[0].pieces.findIndex(
                (p) => p.item.fitting && (p.item.image || r.sample) && !p.owned,
              ),
            );
            setOrder({
              looks,
              previews: r.previews,
              sample: r.sample,
              fitting: r.fitting,
            });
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
  }, [endpoint, status]);
  async function preview(job: string, upload?: FormData, remove = false) {
    setBusy(true);
    show("");
    notify(remove ? "Removing preview…" : "Preparing your preview…");
    try {
      for (let n = 0; n < 25; n++) {
        const body = n === 0 && upload ? upload : new FormData();
        body.set("pass", id);
        if (testing) body.set("testing", "1");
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
        const r = await api(endpoint);
        if (r.status === status) setOrder(r);
      } catch {}
      setBusy(false);
    }
  }
  if (!look || !order)
    return (
      <section className="wb-wrap wb-page">
        <h1>{tr("Look Pass")}</h1>
        <p role="status">{message}</p>
        {testing && (
          <Link className="wb-small-link" href="/account">
            {tr("Manage testing")}
          </Link>
        )}
        <Link className="wb-small-link" href="/saved">
          {tr("Saved looks")}
        </Link>
        <Link href="/contact">{tr("Contact support")}</Link>
      </section>
    );
  return (
    <div className="wb-wrap wb-page">
      {testing && (
        <p className="wb-test-note">
          {tr("Admin testing · $0 Look Pass ·")}{" "}
          {order.sample
            ? tr("Sample outfits and prices")
            : tr("Merchant outfits")}
          <Link href="/account" prefetch={false} className="wb-small-link">
            {tr("Usage & settings →")}
          </Link>
        </p>
      )}
      <p className="wb-label">
        {tr("Your Look Pass ·")} {tr(look.title)}
      </p>
      <h1>
        {tr("Compare")} <i>{tr("your looks.")}</i>
      </h1>
      <div
        className="wb-pass-picker"
        role="group"
        aria-label={tr("Compare outfits")}
      >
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
                  {p.owned || order.sample ? (
                    tr(p.item.name)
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
                      ? tr("Owned")
                      : order.sample
                        ? "Sample · " + usd(p.item.cents)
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
              {usd(total(d).items + total(d).shipping)} {tr("with delivery")}
            </strong>
            <button className="wb-link" onClick={() => exportList(d)}>
              {tr("Download list")}
            </button>
            <button
              className="wb-btn"
              disabled={busy}
              aria-pressed={active === index}
              onClick={() => selectLook(index, d)}
            >
              {active === index ? tr("Selected") : tr("Select for try-on")}
            </button>
          </div>
        ))}
      </div>
      <p className="wb-text">
        {order.sample
          ? tr(
              "These sample outfits use WearBrief artwork. Submitting a portrait runs a real fal preview.",
            )
          : tr(
              "USD prices at purchase, before tax. Confirm current size availability and delivery with each store.",
            )}
      </p>
      <div className="wb-columns">
        <section className="wb-box">
          <h2>{tr("Try a piece on")}</h2>
          <p className="wb-text">
            {tr(
              "Two previews per pass. These simulate appearance and cannot confirm sizing.",
            )}
          </p>
          {order.previews.map((job) => (
            <div key={job.id} className="wb-split">
              <span>{job.garment}</span>
              {job.state === "deleted" ? (
                <small>{tr("Removed")}</small>
              ) : (
                <button
                  className="wb-link"
                  disabled={busy}
                  onClick={() => preview(job.id)}
                >
                  {job.state === "ready"
                    ? tr("View preview")
                    : tr("Check progress")}
                </button>
              )}
            </div>
          ))}
          {testing && !order.fitting && (
            <p>{tr("Live try-on needs FAL_KEY in Vercel Production.")}</p>
          )}
          {order.previews.length < 2 && (!testing || order.fitting) && (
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
                {tr("Garment")}
                <select
                  value={piece}
                  onChange={(e) => pick(Number(e.target.value))}
                >
                  {look.pieces.map((p, i) =>
                    p.item.fitting &&
                    (p.item.image || order.sample) &&
                    !p.owned ? (
                      <option value={i} key={i}>
                        {p.item.source === "Sample"
                          ? tr(p.item.name)
                          : p.item.name}
                      </option>
                    ) : null,
                  )}
                </select>
              </label>
              <label>
                {tr("Your portrait")}
                <input
                  name="photo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  required
                />
                <small>{tr("JPG, PNG or WebP · 3 MB max")}</small>
              </label>
              <label className="wb-check">
                <input required type="checkbox" value="yes" name="consent" />
                {tr(
                  "I agree to send my photo to fal for this preview. WearBrief keeps no photo copy and requests one-hour media expiry.",
                )}{" "}
                <Link href="/privacy">{tr("Privacy")}</Link>
              </label>
              <button disabled={busy} className="wb-btn">
                {tr("Use one preview")}
              </button>
            </form>
          )}
          <p role="status">{message}</p>
        </section>
        {image && (
          <div className="wb-box">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt={tr("Your AI garment preview")} />
            <div className="wb-split">
              <a
                href={image}
                download="WearBrief-preview.jpg"
                className="wb-link"
              >
                {tr("Download preview")}
              </a>
              <button
                className="wb-link"
                disabled={busy}
                onClick={() => preview(shown, undefined, true)}
              >
                {tr("Remove preview")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

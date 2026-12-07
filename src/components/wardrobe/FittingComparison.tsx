"use client";
/* eslint-disable @next/next/no-img-element -- Generated fittings and selected product photos are private or externally hosted. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { priceSummary, type Product } from "@/lib/wardrobe/rules";
import { trackGrowth } from "@/lib/growth/client";
import { message, postJson, preparePhoto, requestJson } from "./client";
import "./fitting-comparison.css";

type Saved = { offer_id: string | null; payload: Product };
type Lane = {
  offer: string;
  file: File | null;
  job: string;
  started: boolean;
  issue: string;
};
type Job = { status: string; message?: string | null; offerId?: string | null };
const lane = (): Lane => ({
  offer: "",
  file: null,
  job: "",
  started: false,
  issue: "",
});
const accepts = "image/jpeg,image/png,image/webp";
const canFit = (p: Product) =>
  Boolean(
    p.image && ["tops", "bottoms", "one-pieces"].includes(p.category ?? ""),
  );
function ProductDetails({ product }: { product: Product }) {
  return (
    <div className="fit-product">
      <strong>{product.title}</strong>
      <span>
        {[product.merchant, priceSummary([product])]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {product.url && (
        <a href={product.url} target="_blank" rel="noreferrer">
          View at retailer
        </a>
      )}
    </div>
  );
}
function FittingView({ id, side }: { id: string; side: string }) {
  const [job, setJob] = useState<Job | null>(null);
  const [product, setProduct] = useState<Product | null>(null);
  const [issue, setIssue] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const data = await requestJson<Job>(
          "/api/try-on/" + encodeURIComponent(id),
        );
        if (!live) return;
        setJob(data);
        setIssue("");
        if (["created", "processing", "submitting"].includes(data.status))
          timer = setTimeout(poll, 4500);
        if (data.status === "completed") trackGrowth("tryon_completed", id);
      } catch (error) {
        if (live) setIssue(message(error));
      }
    }
    void poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [id, retry]);
  const offer = job?.offerId;
  useEffect(() => {
    if (!offer) return;
    let live = true;
    requestJson<{ product: Product }>(
      "/api/wardrobe?offer=" + encodeURIComponent(offer),
    )
      .then((data) => {
        if (live) setProduct(data.product);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [offer]);
  return (
    <article className="room-panel fit-lane">
      <h2>{side}</h2>
      {job?.status === "completed" ? (
        <img
          src={"/api/try-on/" + encodeURIComponent(id) + "?media=after"}
          alt={side + " result"}
        />
      ) : (
        <p role="status">
          {job?.message ||
            (job ? "Fitting status: " + job.status : "Loading fitting…")}
        </p>
      )}
      {issue && (
        <p role="status">
          {issue}{" "}
          <button className="room-link" onClick={() => setRetry(retry + 1)}>
            Check status
          </button>
        </p>
      )}
      {product && <ProductDetails product={product} />}
      <Link href={"/try-on/" + encodeURIComponent(id)}>Open fitting</Link>
    </article>
  );
}

export default function FittingComparison({
  left,
  right,
  offer,
}: {
  left?: string;
  right?: string;
  offer?: string;
}) {
  const router = useRouter();
  const [products, setProducts] = useState<Saved[]>([]);
  const [history, setHistory] = useState<{ id: string; created_at: string }[]>(
    [],
  );
  const [previous, setPrevious] = useState(["", ""]);
  const [lanes, setLanes] = useState<Lane[]>(() => [
    { ...lane(), offer: offer ?? "" },
    lane(),
  ]);
  const [portrait, setPortrait] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const lock = useRef(false);
  const uploaded = useRef(
    new WeakMap<File, Partial<Record<"portrait" | "garment", string>>>(),
  );
  const hasPair = Boolean(left && right && left !== right);
  useEffect(() => {
    if (hasPair) return;
    let live = true;
    async function load() {
      const [library, featured, results] = await Promise.allSettled([
        requestJson<{ products: Saved[] }>("/api/wardrobe"),
        offer
          ? requestJson<{ product: Product }>(
              "/api/wardrobe?offer=" + encodeURIComponent(offer),
            )
          : Promise.resolve(null),
        requestJson<{
          jobs: { id: string; status: string; created_at: string }[];
        }>("/api/try-on"),
      ]);
      if (!live) return;
      const choices =
        library.status === "fulfilled"
          ? library.value.products.filter(
              (p) => p.offer_id && canFit(p.payload),
            )
          : [];
      if (
        offer &&
        featured.status === "fulfilled" &&
        featured.value &&
        canFit(featured.value.product) &&
        !choices.some((p) => p.offer_id === offer)
      )
        choices.unshift({ offer_id: offer, payload: featured.value.product });
      setProducts(choices);
      if (offer && !choices.some((p) => p.offer_id === offer)) {
        setLanes((value) =>
          value.map((p) => (p.offer === offer ? { ...p, offer: "" } : p)),
        );
      }
      if (results.status === "fulfilled")
        setHistory(results.value.jobs.filter((p) => p.status === "completed"));
      if (library.status === "rejected") setNotice(message(library.reason));
    }
    void load();
    return () => {
      live = false;
    };
  }, [offer, hasPair]);
  async function upload(file: File, purpose: "portrait" | "garment") {
    const cache = uploaded.current.get(file) ?? {};
    if (cache[purpose]) return cache[purpose];
    const { id } = await requestJson<{ id: string }>("/api/uploads", {
      method: "POST",
      headers: {
        "Content-Type": "image/jpeg",
        "x-photo-consent": "yes",
        "x-image-purpose": purpose,
      },
      body: await preparePhoto(file),
    });
    uploaded.current.set(file, { ...cache, [purpose]: id });
    return id;
  }
  function change(index: number, update: Partial<Lane>) {
    setLanes((rows) =>
      rows.map((row, i) =>
        i === index ? { ...row, ...update, job: "", issue: "" } : row,
      ),
    );
    setConsent(false);
  }
  function openPair(a: string, b: string) {
    router.push(
      "/try-on/compare?left=" +
        encodeURIComponent(a) +
        "&right=" +
        encodeURIComponent(b),
    );
  }
  const pending = lanes.filter((row) => !row.started).length;
  const samePiece = Boolean(
    lanes[0].offer && lanes[0].offer === lanes[1].offer,
  );
  async function start() {
    if (
      lock.current ||
      !consent ||
      !portrait ||
      samePiece ||
      lanes.some((row) => !row.offer && !row.file)
    )
      return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    const draft = lanes.map((row) => ({
      ...row,
      job: row.job || crypto.randomUUID(),
      issue: "",
    }));
    setLanes(draft);
    try {
      const portraitId = await upload(portrait, "portrait");
      for (const [index, row] of draft.entries()) {
        if (row.started) continue;
        try {
          const source = row.offer
            ? { offerId: row.offer }
            : { garmentId: await upload(row.file!, "garment") };
          await postJson("/api/try-on", {
            id: row.job,
            portraitId,
            ...source,
            category: "auto",
            consent: true,
          });
          row.started = true;
          trackGrowth("tryon_started", row.job);
        } catch (error) {
          row.issue = message(error);
        }
        setLanes(draft.map((entry) => ({ ...entry })));
        if (!row.started && index === 0) break;
      }
      if (draft.every((row) => row.started))
        openPair(draft[0].job, draft[1].job);
    } catch (error) {
      setNotice(message(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="page-shell room-page">
      <header className="room-heading">
        <h1>Compare fittings.</h1>
        <p>See two garments on the same portrait, side by side.</p>
      </header>
      {hasPair ? (
        <>
          <div className="fit-columns">
            <FittingView key={left} id={left!} side="First fitting" />
            <FittingView key={right} id={right!} side="Second fitting" />
          </div>
          <Link className="room-link" href="/try-on/compare">
            Choose another pair
          </Link>
        </>
      ) : (
        <>
          <label className="room-field">
            Your portrait for both fittings
            <input
              type="file"
              accept={accepts}
              disabled={busy || lanes.some((row) => row.started)}
              onChange={(event) => {
                setPortrait(event.target.files?.[0] ?? null);
                setConsent(false);
                setLanes((rows) =>
                  rows.map((row) => ({ ...row, job: "", issue: "" })),
                );
              }}
            />
          </label>
          <div className="fit-columns">
            {lanes.map((row, i) => {
              const product = products.find(
                (p) => p.offer_id === row.offer,
              )?.payload;
              return (
                <fieldset
                  className="room-panel fit-lane"
                  key={i}
                  disabled={busy || row.started}
                >
                  <legend>{i ? "Second garment" : "First garment"}</legend>
                  {products.length > 0 && (
                    <label className="room-field">
                      Saved garment
                      <select
                        value={row.offer}
                        onChange={(event) =>
                          change(i, { offer: event.target.value, file: null })
                        }
                      >
                        <option value="">Upload a garment</option>
                        {products.map((p) => (
                          <option key={p.offer_id} value={p.offer_id!}>
                            {p.payload.title}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {product ? (
                    <ProductDetails product={product} />
                  ) : (
                    <label className="room-field">
                      Garment photo
                      <input
                        type="file"
                        accept={accepts}
                        onChange={(event) =>
                          change(i, {
                            file: event.target.files?.[0] ?? null,
                            offer: "",
                          })
                        }
                      />
                    </label>
                  )}
                  {row.issue && <p role="alert">{row.issue}</p>}
                  {row.started && (
                    <Link href={"/try-on/" + row.job}>
                      View started fitting
                    </Link>
                  )}
                </fieldset>
              );
            })}
          </div>
          {samePiece && <p role="status">Choose two different garments.</p>}
          <label className="room-consent">
            <input
              type="checkbox"
              checked={consent}
              disabled={busy}
              onChange={(event) => setConsent(event.target.checked)}
            />
            I have permission to use these photos and agree to WearBrief sending
            them to fal, which runs the FASHN model for each fitting.
          </label>
          <button
            className="button"
            disabled={
              busy ||
              !consent ||
              !portrait ||
              samePiece ||
              !pending ||
              lanes.some((p) => !p.file && !p.offer)
            }
            onClick={start}
          >
            {busy
              ? "Starting fittings…"
              : pending === 2
                ? "Generate both · 2 try-on credits"
                : "Start remaining fitting · 1 try-on credit"}
          </button>
          {notice && (
            <p className="room-notice" role="status">
              {notice} <Link href="/login?next=/try-on/compare">Sign in</Link>
            </p>
          )}
          {history.length >= 2 && (
            <details className="room-details">
              <summary>Compare two existing fittings for free</summary>
              <div className="fit-columns">
                {previous.map((id, i) => (
                  <label className="room-field" key={i}>
                    {i ? "Second fitting" : "First fitting"}
                    <select
                      value={id}
                      onChange={(event) =>
                        setPrevious(
                          previous.map((v, n) =>
                            n === i ? event.target.value : v,
                          ),
                        )
                      }
                    >
                      <option value="">Choose a fitting</option>
                      {history.map((p) => (
                        <option key={p.id} value={p.id}>
                          {new Date(p.created_at).toLocaleString()}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <button
                className="button secondary"
                disabled={
                  !previous[0] || !previous[1] || previous[0] === previous[1]
                }
                onClick={() => openPair(previous[0], previous[1])}
              >
                View side by side
              </button>
            </details>
          )}
        </>
      )}
    </section>
  );
}

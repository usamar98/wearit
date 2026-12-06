"use client";
import { trackGrowth } from "@/lib/growth/client";
/* eslint-disable @next/next/no-img-element -- Private media, transient previews and third-party thumbnails load directly without the Next image cache. */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, Plus, Share2 } from "lucide-react";
import { priceSummary, type Product } from "@/lib/wardrobe/rules";
import { FetchProblem, message, postJson, requestJson } from "./client";
import { exportCard } from "./card";
import {
  closetCategories,
  type ClosetGarment,
  type ClosetCategory,
} from "@/lib/closet/types";
import { markets, type Market } from "@/lib/shopping/types";
import OutfitWatch, { WatchInbox } from "@/components/watches/OutfitWatch";
type Library = {
  collections: {
    id: string;
    name: string;
    market?: Market | null;
    budget_cents?: number | null;
  }[];
  pins?: { collection_id: string; garment_id: string }[];
  garments?: ClosetGarment[];
  products: { id: string; payload: Product & { totalCents?: number | null } }[];
  results: { id: string; created_at: string }[];
  items: {
    id: string;
    product_id: string | null;
    result_id: string | null;
    collection_id: string;
  }[];
  shares: { id: string; kind: string; created_at: string }[];
};
const empty: Library = {
  collections: [],
  products: [],
  results: [],
  items: [],
  shares: [],
};
export default function SavedLooks({ initial }: { initial?: string }) {
  const [data, setData] = useState<Library>(empty);
  const [active, setActive] = useState(initial ?? "");
  const [name, setName] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [categories, setCategories] = useState<Record<string, ClosetCategory>>(
    {},
  );
  const [rename, setRename] = useState("");
  const [err, setErr] = useState("");
  const [guest, setGuest] = useState(false);
  const [busy, setBusy] = useState(false);
  const [productId, setProductId] = useState("");
  const [resultId, setResultId] = useState("");
  const [publicResult, setPublicResult] = useState("");
  const [consent, setConsent] = useState(false);
  const [mode, setMode] = useState<"look" | "poll">("look");
  const [poll, setPoll] = useState<
    { collectionId: string; resultId: string | null }[]
  >([]);
  const [link, setLink] = useState("");
  const load = useCallback(async () => {
    const result = await requestJson<Library>("/api/wardrobe");
    setData(result);
    setActive((previous) =>
      result.collections.some((row) => row.id === previous)
        ? previous
        : (result.collections[0]?.id ?? ""),
    );
  }, []);
  useEffect(() => {
    let mounted = true;
    requestJson<Library>("/api/wardrobe")
      .then((value) => {
        if (mounted) {
          setData(value);
          setSignedIn(true);
          setActive((previous) =>
            value.collections.some((c) => c.id === previous)
              ? previous
              : (value.collections[0]?.id ?? ""),
          );
        }
      })
      .catch((e) => {
        if (mounted) {
          setErr(message(e));
          setGuest(e instanceof FetchProblem && e.status === 401);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);
  const collection = data.collections.find((c) => c.id === active);
  const items = data.items.filter((item) => item.collection_id === active);
  const products = data.products.filter((p) =>
    items.some((item) => item.product_id === p.id),
  );
  const results = data.results.filter((r) =>
    items.some((item) => item.result_id === r.id),
  );
  const pins = (data.garments ?? []).filter((garment) =>
    data.pins?.some(
      (pin) => pin.collection_id === active && pin.garment_id === garment.id,
    ),
  );
  const currency = collection?.market && markets[collection.market]?.currency;
  const formatter = currency
    ? new Intl.NumberFormat("en", { style: "currency", currency })
    : null;
  const total =
    priceSummary(
      products.map(({ payload }) => ({
        ...payload,
        priceCents: payload.totalCents ?? payload.priceCents,
      })),
    ) ?? (!products.length && formatter ? formatter.format(0) : null);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      await work();
    } catch (e) {
      setErr(message(e));
      setGuest(e instanceof FetchProblem && e.status === 401);
    } finally {
      setBusy(false);
    }
  }
  const change = (body: unknown) =>
    run(async () => {
      await postJson("/api/wardrobe", body);
      await load();
    });
  function select(id: string) {
    setActive(id);
    setResultId("");
    setPublicResult("");
    setProductId("");
    setConsent(false);
    setLink("");
    setRename("");
  }
  function startShare() {
    return run(async () => {
      const share = await postJson<{ url: string; id: string }>("/api/shares", {
        kind: mode,
        consent,
        looks:
          mode === "poll"
            ? poll
            : [{ collectionId: active, resultId: publicResult || null }],
      });
      trackGrowth("outfit_shared", share.id);
      setLink(window.location.origin + share.url);
      setConsent(false);
      await load();
    });
  }
  return (
    <section className="page-shell room-page">
      <header className="room-heading">
        <p className="eyebrow">PERSONAL WARDROBE</p>
        <h1>Saved looks.</h1>
        <p>Your products, owned clothes, and private fittings.</p>
        <Link className="room-link" href="/closet">
          Open my closet
        </Link>
      </header>
      {err && (
        <p className="room-notice" role="status">
          {err} {guest && <Link href="/login?next=/saved">Sign in</Link>}
        </p>
      )}
      {signedIn && <WatchInbox revision={data} />}
      <div className="room-library">
        <aside className="room-sidebar">
          <h2>Collections</h2>
          {data.collections.map((c) => (
            <button
              className={"room-tab " + (c.id === active ? "selected" : "")}
              onClick={() => select(c.id)}
              key={c.id}
            >
              <Bookmark size={16} />
              {c.name}
            </button>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const result = await postJson<{ id: string }>("/api/wardrobe", {
                  action: "create",
                  name,
                });
                setName("");
                await load();
                select(result.id);
              });
            }}
          >
            <label className="room-field">
              New collection
              <input
                maxLength={80}
                placeholder="Collection name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
            <button
              className="button secondary"
              disabled={busy || !name.trim()}
            >
              <Plus size={15} />
              Create collection
            </button>
          </form>
        </aside>
        <div className="room-shelf">
          {collection ? (
            <>
              <h2>{collection.name}</h2>
              <div className="room-actions">
                <Link
                  className="button secondary"
                  href={"/builder?collection=" + collection.id}
                >
                  Complete this look
                </Link>
              </div>
              {formatter && collection.budget_cents != null && (
                <p>
                  Shopping budget{" "}
                  <strong>
                    {formatter.format(collection.budget_cents / 100)}
                  </strong>
                </p>
              )}
              <div className="room-tiles">
                {pins.map((pin) => (
                  <article key={pin.id}>
                    {pin.photoId && (
                      <img
                        src={"/api/closet?id=" + pin.id + "&media=photo"}
                        alt={pin.name}
                        loading="lazy"
                      />
                    )}
                    <strong>{pin.name}</strong>
                    <small>
                      Owned · {formatter ? formatter.format(0) : "0"} toward
                      budget
                    </small>
                  </article>
                ))}
                {items.map((item) => {
                  const p = data.products.find(
                    (v) => v.id === item.product_id,
                  )?.payload;
                  const image = item.result_id
                    ? "/api/try-on/" + item.result_id + "?media=after"
                    : p?.image;
                  return (
                    <article key={item.id}>
                      {image && (
                        <img
                          src={image}
                          alt={p?.title ?? "Saved fitting"}
                          loading="lazy"
                        />
                      )}
                      <strong>{p?.title ?? "Virtual fitting"}</strong>
                      {p && (
                        <small>
                          {p.merchant} {priceSummary([p])}
                        </small>
                      )}
                      {p?.url && (
                        <a href={p.url} target="_blank" rel="noreferrer">
                          View product
                        </a>
                      )}
                      {p && item.product_id && (
                        <>
                          {!closetCategories.includes(
                            p.category as ClosetCategory,
                          ) && (
                            <label className="room-field">
                              Garment category
                              <select
                                value={categories[item.id] ?? ""}
                                onChange={(event) =>
                                  setCategories({
                                    ...categories,
                                    [item.id]: event.target
                                      .value as ClosetCategory,
                                  })
                                }
                              >
                                <option value="">Choose a category</option>
                                {closetCategories.map((category) => (
                                  <option key={category} value={category}>
                                    {category}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                          <button
                            className="room-link"
                            disabled={
                              busy ||
                              (!closetCategories.includes(
                                p.category as ClosetCategory,
                              ) &&
                                !categories[item.id])
                            }
                            onClick={() =>
                              void run(async () => {
                                await postJson("/api/closet/outfits", {
                                  action: "markOwned",
                                  collectionId: active,
                                  productId: item.product_id,
                                  category: categories[item.id],
                                });
                                await load();
                              })
                            }
                          >
                            I own this now
                          </button>
                        </>
                      )}
                      {item.result_id && (
                        <Link href={"/try-on/" + item.result_id}>
                          Open fitting
                        </Link>
                      )}
                      <button
                        className="room-link"
                        disabled={busy}
                        onClick={() =>
                          change({ action: "removeItem", id: item.id })
                        }
                      >
                        Remove
                      </button>
                    </article>
                  );
                })}
              </div>
              {!items.length && !pins.length && (
                <p>Add a saved product or fitting to put this look together.</p>
              )}
              {total && (
                <p>
                  Reported product total <strong>{total}</strong>
                </p>
              )}
              {signedIn && (
                <OutfitWatch
                  key={active + "/" + products.map((p) => p.id).join(",")}
                  collectionId={active}
                />
              )}
              <div className="room-fields">
                {data.products.length > 0 &&
                  collection.budget_cents == null && (
                    <div>
                      <label className="room-field">
                        Add a saved product
                        <select
                          value={productId}
                          onChange={(e) => setProductId(e.target.value)}
                        >
                          <option value="">Choose a product</option>
                          {data.products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.payload.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        className="room-link"
                        disabled={!productId || busy}
                        onClick={() =>
                          change({
                            action: "addProduct",
                            id: active,
                            productId,
                          })
                        }
                      >
                        Add product
                      </button>
                    </div>
                  )}
                {data.results.length > 0 && (
                  <div>
                    <label className="room-field">
                      Add a fitting
                      <select
                        value={resultId}
                        onChange={(e) => setResultId(e.target.value)}
                      >
                        <option value="">Choose a fitting</option>
                        {data.results.map((r) => (
                          <option key={r.id} value={r.id}>
                            {new Date(r.created_at).toLocaleString()}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      className="room-link"
                      disabled={!resultId || busy}
                      onClick={() =>
                        change({ action: "addResult", id: active, resultId })
                      }
                    >
                      Add fitting
                    </button>
                  </div>
                )}
              </div>
              <details className="room-details">
                <summary>Edit collection</summary>
                <label className="room-field">
                  New name
                  <input
                    maxLength={80}
                    value={rename}
                    onChange={(e) => setRename(e.target.value)}
                  />
                </label>
                <div className="room-actions">
                  <button
                    className="room-link"
                    disabled={busy || !rename.trim()}
                    onClick={() =>
                      change({ action: "rename", id: active, name: rename })
                    }
                  >
                    Rename
                  </button>
                  <button
                    className="room-link"
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Delete this collection? Existing shared snapshots can be revoked below.",
                        )
                      )
                        void change({ action: "removeCollection", id: active });
                    }}
                  >
                    Delete collection
                  </button>
                </div>
              </details>
              {items.length > 0 && (
                <details className="room-details">
                  <summary>Share or export a look</summary>
                  {pins.length > 0 && (
                    <p>Your closet pins and their photos stay private.</p>
                  )}
                  <label className="room-field">
                    Selected fitting
                    <select
                      value={publicResult}
                      onChange={(e) => {
                        setPublicResult(e.target.value);
                        setConsent(false);
                      }}
                    >
                      <option value="">Products only</option>
                      {results.map((r) => (
                        <option key={r.id} value={r.id}>
                          {new Date(r.created_at).toLocaleString()}
                        </option>
                      ))}
                    </select>
                  </label>
                  {publicResult && (
                    <div className="room-actions">
                      {(["square", "story"] as const).map((format) => (
                        <button
                          className="button secondary"
                          disabled={busy}
                          key={format}
                          onClick={() =>
                            run(() =>
                              exportCard(
                                {
                                  name: collection.name,
                                  resultId: publicResult,
                                  products: products.map((p) => p.payload),
                                },
                                format,
                              ),
                            )
                          }
                        >
                          Export {format} card
                        </button>
                      ))}
                    </div>
                  )}
                  <label className="room-field">
                    Link type
                    <select
                      value={mode}
                      onChange={(e) => {
                        setMode(e.target.value as "look" | "poll");
                        setConsent(false);
                        setLink("");
                      }}
                    >
                      <option value="look">Share this look</option>
                      <option value="poll">Ask friends to vote</option>
                    </select>
                  </label>
                  {mode === "poll" && (
                    <div>
                      <p>
                        Choose a fitting and add it to the poll. Switch
                        collections to add another.
                      </p>
                      <button
                        className="room-link"
                        disabled={
                          !publicResult ||
                          poll.length >= 4 ||
                          poll.some((row) => row.resultId === publicResult)
                        }
                        onClick={() => {
                          setPoll([
                            ...poll,
                            { collectionId: active, resultId: publicResult },
                          ]);
                          setConsent(false);
                        }}
                      >
                        Add this fitting to poll
                      </button>
                      {poll.map((row, i) => (
                        <div className="room-poll-line" key={row.resultId}>
                          <span>
                            {
                              data.collections.find(
                                (c) => c.id === row.collectionId,
                              )?.name
                            }{" "}
                            · Option {i + 1}
                          </span>
                          <button
                            className="room-link"
                            onClick={() => {
                              setPoll(poll.filter((_, n) => n !== i));
                              setConsent(false);
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <label className="room-consent">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                    />
                    <span>
                      I agree that anyone with this link can view the selected
                      fitting images and the products in these collections.
                      Messaging apps may keep a copy of the link preview.
                    </span>
                  </label>
                  <button
                    className="button"
                    disabled={
                      busy || !consent || (mode === "poll" && poll.length < 2)
                    }
                    onClick={startShare}
                  >
                    <Share2 size={16} />
                    Create {mode === "poll" ? "voting" : "sharing"} link
                  </button>
                  {link && (
                    <div className="room-share-link">
                      <label className="room-field">
                        Your share link
                        <input
                          readOnly
                          value={link}
                          onFocus={(e) => e.target.select()}
                        />
                      </label>
                      <a href={link} target="_blank" rel="noreferrer">
                        Open shared page
                      </a>
                    </div>
                  )}
                </details>
              )}
            </>
          ) : (
            <div className="room-empty">
              <Bookmark size={32} strokeWidth={1.3} />
              <h2>Your collection starts here.</h2>
              <p>
                Save a product from discovery or keep a fitting from your
                fitting room.
              </p>
              <Link className="button secondary" href="/discover">
                Discover clothing
              </Link>
            </div>
          )}
        </div>
      </div>
      {(data.products.length > 0 || data.results.length > 0) && (
        <details className="room-details">
          <summary>All saved products and generated fittings</summary>
          {data.products.map((p) => (
            <div className="room-poll-line" key={p.id}>
              <span>{p.payload.title}</span>
              <button
                className="room-link"
                onClick={() => change({ action: "removeProduct", id: p.id })}
              >
                Remove product
              </button>
            </div>
          ))}
          {data.results.map((r) => (
            <div className="room-poll-line" key={r.id}>
              <Link href={"/try-on/" + r.id}>
                Fitting · {new Date(r.created_at).toLocaleString()}
              </Link>
              <button
                className="room-link"
                onClick={() => {
                  if (
                    confirm(
                      "Permanently delete this generated fitting and remove its shared image?",
                    )
                  )
                    void change({ action: "removeResult", id: r.id });
                }}
              >
                Delete fitting
              </button>
            </div>
          ))}
        </details>
      )}
      {data.shares.length > 0 && (
        <details className="room-details">
          <summary>Manage shared links ({data.shares.length})</summary>
          {data.shares.map((s) => (
            <div className="room-poll-line" key={s.id}>
              <span>
                {s.kind === "poll" ? "Voting page" : "Shared look"} ·{" "}
                {new Date(s.created_at).toLocaleString()}
              </span>
              <button
                className="room-link"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await requestJson("/api/shares?id=" + s.id, {
                      method: "DELETE",
                    });
                    setLink("");
                    await load();
                  })
                }
              >
                Revoke link
              </button>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

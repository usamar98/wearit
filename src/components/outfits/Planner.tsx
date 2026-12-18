"use client";
import { useCallback, useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  Download,
  ImagePlus,
  ShoppingBag,
  X,
} from "lucide-react";
import {
  sample,
  examples,
  draftSchema,
  type Draft,
  total,
} from "@/lib/outfits/model";
import {
  useLibrary,
  stash,
  api,
  event,
  note,
  exportList,
  localDraft,
} from "./library";
import { Budget, Details, Rows, Totals, CheckoutOffer } from "./PlanParts";
import { Tile } from "./Tile";
import type { settings } from "@/lib/outfits/server";

export type Mode = "photo" | "occasion" | "result" | "calculator" | "resume";
export function Planner({
  initial,
  mode,
  config,
  testing = false,
  saved,
  reuseIndex,
}: {
  initial: Draft;
  mode: Mode;
  config: ReturnType<typeof settings>;
  testing?: boolean;
  saved?: string;
  reuseIndex?: string;
}) {
  const [d, edit] = useState(initial),
    [view, setView] = useState(mode),
    [eligible, allow] = useState(false);
  const [file, pick] = useState<File>(),
    [url, setUrl] = useState(""),
    [consent, approve] = useState(false);
  const [message, notify] = useState(""),
    [busy, working] = useState(""),
    [offer, setOffer] = useState(false);
  const lib = useLibrary(),
    restored = useRef(false);
  const samplePhoto = examples[d.theme],
    t = total(d),
    calc = view === "calculator",
    result = view === "result",
    photo = view === "photo";
  const canSearch = config.discovery || config.feed;
  const invalid = !draftSchema.safeParse(d).success;
  const reusable = Array.from(
    new Map(
      lib.looks.flatMap((l) =>
        l.pieces.filter((p) => p.owned).map((p) => [p.item.name, p] as const),
      ),
    ).values(),
  );
  useEffect(() => {
    if (restored.current || mode !== "resume" || (saved && !lib.loaded)) return;
    const raf = requestAnimationFrame(() => {
      restored.current = true;
      const state = saved
        ? { draft: lib.looks.find((l) => l.id === saved), eligible: false }
        : localDraft();
      if (state?.draft && reuseIndex !== undefined) {
        const piece = state.draft.pieces[Number(reuseIndex)];
        const fresh = sample(state.draft.theme, crypto.randomUUID());
        fresh.pieces.forEach((p) => (p.owned = false));
        if (piece?.owned) {
          const i = fresh.pieces.findIndex((p) => p.kind === piece.kind);
          if (i >= 0) fresh.pieces[i] = piece;
          else fresh.pieces.push(piece);
        }
        edit(fresh);
        setView("occasion");
      } else if (state?.draft) {
        edit(state.draft);
        allow(state.eligible);
        setView("result");
      } else {
        setView("occasion");
        notify("Start a new plan or open a look from Saved looks.");
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [mode, saved, lib.loaded, lib.looks, reuseIndex]);
  useEffect(() => {
    if (!file) return;
    const src = URL.createObjectURL(file);
    const frame = requestAnimationFrame(() => setUrl(src));
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(src);
    };
  }, [file]);
  function change(next: Draft) {
    allow(false);
    setOffer(false);
    notify("");
    // Changes to size or delivery constraints invalidate earlier stock checks.
    if (
      ["size", "date", "flats", "shoeSize"].some(
        (k) => next[k as keyof Draft] !== d[k as keyof Draft],
      )
    ) {
      next = {
        ...next,
        pieces: next.pieces.map((p) =>
          p.item.url
            ? {
                ...p,
                alternative: undefined,
                item: {
                  name: p.item.name,
                  cents: p.item.cents,
                  source: "Estimate",
                },
              }
            : p,
        ),
      };
    }
    if (next.flats) {
      next = {
        ...next,
        pieces: next.pieces.map((p) => {
          if (p.owned || p.kind !== "Shoes" || p.item.source !== "Sample")
            return p;
          if (/heel|sandal/i.test(p.item.name) && p.alternative)
            return { ...p, item: p.alternative, alternative: undefined };
          return p.alternative && /heel|sandal/i.test(p.alternative.name)
            ? { ...p, alternative: undefined }
            : p;
        }),
      };
    }
    edit(next);
  }
  function removePhoto() {
    pick(undefined);
    setUrl("");
    approve(false);
  }
  // A file chosen before hydration is already in the input when the ref attaches.
  const acceptPhoto = useCallback((input: HTMLInputElement | null) => {
    const next = input?.files?.[0];
    if (!input || !next) return;
    input.value = "";
    setUrl("");
    approve(false);
    if (
      next.size > 3145728 ||
      !["image/jpeg", "image/png", "image/webp"].includes(next.type)
    ) {
      pick(undefined);
      notify("Choose a JPG, PNG or WebP under 3 MB.");
      return;
    }
    pick(next);
    notify("");
  }, []);
  function selectTheme(index: number) {
    const next = sample(index, crypto.randomUUID());
    change({
      ...next,
      budget: d.budget,
      reserve: d.reserve,
      date: d.date,
      size: d.size,
      shoeSize: d.shoeSize,
      flats: d.flats,
      pieces: next.pieces.map(
        (p) =>
          (result
            ? null
            : d.pieces.find((r) => r.owned && r.kind === p.kind)) || {
            ...p,
            owned: false,
          },
      ),
    });
  }
  function reveal(next: Draft, ok = false) {
    edit(next);
    allow(ok);
    stash(next, ok);
    setView("result");
    setOffer(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  function manualPlan() {
    const next = photo
      ? {
          ...d,
          inspiration: true,
          title: "My inspiration",
          pieces: [
            {
              kind: "Other" as const,
              item: {
                name: "First piece",
                source: "Manual" as const,
                cents: null,
              },
              owned: false,
            },
          ],
        }
      : d;
    reveal({ ...next, id: crypto.randomUUID() });
  }
  async function plan(analysis = false, listings = false) {
    if (invalid || busy) return;
    notify("");
    if ((photo && !config.photo) || (!analysis && !canSearch))
      return manualPlan();
    working(analysis ? "Reading your photo…" : "Checking store prices…");
    try {
      const form = new FormData();
      if (testing) form.set("testing", "1");
      if (listings) form.set("search", "discovery");
      form.set("draft", JSON.stringify(d));
      if (analysis && file) {
        form.set("photo", file);
        form.set("consent", consent ? "yes" : "no");
      }
      let r = await api("plan", form);
      for (let i = 0; r.ticket && i < 25; i++) {
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(2000 + i * 600, 8000)),
        );
        const f = new FormData();
        if (testing) f.set("testing", "1");
        f.set("ticket", r.ticket);
        f.set("proof", r.proof);
        r = await api("plan", f);
      }
      if (r.ticket)
        throw Error(
          "The retailer search is delayed. Keep this plan and try again later.",
        );
      const next = draftSchema.parse(r.draft);
      reveal(next, r.eligible);
      if (analysis) {
        event("photo");
        notify(
          "Review the estimated prices and mark anything you own before finding matches.",
        );
      } else if (total(next).unknown)
        notify(
          "Some pieces couldn’t be matched. Edit your preferences or enter those prices manually.",
        );
      else if ((total(next).remaining ?? -1) >= 0 && total(next).missing.length)
        event("completed");
    } catch (e) {
      notify(note(e));
    } finally {
      working("");
    }
  }
  async function buy() {
    stash(d, true);
    if (!lib.signed) return;
    working("Opening Stripe…");
    try {
      const r = await api("pass", { draft: d });
      event("checkout");
      window.location.assign(r.url);
    } catch (e) {
      notify(note(e));
      working("");
    }
  }
  async function testPass() {
    working("Opening free test pass…");
    try {
      const r = await api(
        "testing",
        eligible ? { action: "pass", draft: d } : { action: "sample" },
      );
      window.location.assign(r.url);
    } catch (e) {
      notify(note(e));
      working("");
    }
  }
  async function save() {
    working("Saving…");
    try {
      await lib.save(d);
      notify(
        lib.testing
          ? "Saved to your private test library."
          : lib.signed
            ? "Saved to your account."
            : "Saved on this device. Sign in from Saved looks to sync.",
      );
    } catch (e) {
      notify(note(e));
    } finally {
      working("");
    }
  }
  const reuse = reusable.length > 0 && (
    <details className="wb-fold">
      <summary>
        Use my saved clothes
        <ChevronDown size={16} />
      </summary>
      {reusable.map((piece) => (
        <button
          type="button"
          className="wb-row wb-select"
          key={piece.item.name}
          onClick={() => {
            const i = d.pieces.findIndex((p) => p.kind === piece.kind);
            if (i < 0 && d.pieces.length >= 8) {
              notify("Remove a piece before adding another.");
              return;
            }
            change({
              ...d,
              pieces:
                i < 0
                  ? [...d.pieces, piece]
                  : d.pieces.map((p, j) => (i === j ? piece : p)),
            });
          }}
        >
          <Tile item={piece.item} />
          {piece.item.name}
          {d.pieces.some((p) => p.owned && p.item.name === piece.item.name) && (
            <Check size={16} />
          )}
        </button>
      ))}
    </details>
  );
  const feedback = (
    <div role="status" className="wb-message">
      {busy ||
        message ||
        (invalid
          ? "Give each piece a name and set a positive budget above your buffer."
          : "")}
    </div>
  );
  if (view === "resume")
    return (
      <p className="wb-wrap wb-page" role="status">
        Opening your look…
      </p>
    );
  if (calc)
    return (
      <section className="wb-wrap wb-page">
        <p className="wb-label">
          <span />
          Free · No sign-in
        </p>
        <h1>
          Outfit budget <i>calculator.</i>
        </h1>
        <p className="wb-text">
          Enter item prices in US dollars, set a buffer for tax and shipping,
          and remove anything you own. Sample prices are editable.
        </p>
        <div className="wb-columns wb-calculator">
          <div className="wb-box">
            <h2>Your pieces</h2>
            <Rows d={d} change={change} manual />
            {reuse}
          </div>
          <aside className="wb-box">
            <h2>Your spending limit</h2>
            <Budget d={d} change={change} />
            <Totals d={d} change={change} />
            {feedback}
            {invalid ? (
              <button disabled className="wb-btn">
                Use in Create
              </button>
            ) : (
              <Link
                href="/create?resume=1"
                className="wb-btn"
                onClick={() => stash(d)}
              >
                Use in Create <ArrowRight size={17} />
              </Link>
            )}
            <button className="wb-small-link" onClick={() => exportList(d)}>
              <Download size={15} />
              Download shopping list
            </button>
          </aside>
        </div>
      </section>
    );
  return (
    <section className="wb-wrap wb-page">
      {testing && (
        <p className="wb-test-note">
          Admin testing · Free Look Pass · $50 daily API limit
          <a href="/account" className="wb-small-link">
            Usage & settings →
          </a>
        </p>
      )}
      <div className="wb-columns">
        <div className="wb-stage">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="Your private outfit reference" />
          ) : (
            <Image
              src={samplePhoto.image}
              alt={samplePhoto.alt}
              fill
              loading="eager"
              sizes="(max-width:800px) 95vw, 600px"
            />
          )}
          <span>
            {url
              ? "Your reference"
              : result &&
                  !d.inspiration &&
                  d.pieces.every((p) => p.item.source === "Sample")
                ? "Sample look"
                : "Style inspiration"}
          </span>
          {url && (
            <button aria-label="Remove photo" onClick={removePhoto}>
              <X size={19} />
            </button>
          )}
        </div>
        <div className="wb-editor">
          {!result ? (
            <>
              <p className="wb-label">
                <span />
                Create a look
              </p>
              <h1>
                {photo ? (
                  <>
                    Recreate <i>a look.</i>
                  </>
                ) : (
                  <>
                    Dress for <i>the occasion.</i>
                  </>
                )}
              </h1>
              <div className="wb-tabs">
                <button
                  disabled={!!busy}
                  aria-pressed={!photo}
                  onClick={() => {
                    removePhoto();
                    setView("occasion");
                    notify("");
                  }}
                >
                  By occasion
                </button>
                <button
                  disabled={!!busy}
                  aria-pressed={photo}
                  onClick={() => {
                    setView("photo");
                    notify("");
                  }}
                >
                  From a photo
                </button>
              </div>
              <fieldset disabled={!!busy}>
                {photo ? (
                  <>
                    <label className="wb-drop">
                      <ImagePlus />
                      {file ? "Choose a different photo" : "Upload an outfit"}
                      <small>JPG, PNG or WebP · 3 MB max</small>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        ref={acceptPhoto}
                        onChange={(e) => acceptPhoto(e.currentTarget)}
                      />
                    </label>
                    {config.photo ? (
                      <label className="wb-check">
                        <input
                          type="checkbox"
                          checked={consent}
                          onChange={(e) => approve(e.target.checked)}
                        />
                        I have permission to send this image to Google Gemini
                        for clothing analysis. WearBrief keeps no copy.{" "}
                        <Link href="/privacy">Privacy</Link>
                      </label>
                    ) : (
                      <p className="wb-text">
                        Photo analysis is offline. Your reference stays in this
                        tab while you add prices by hand.
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <label>
                      Occasion
                      <select
                        value={d.theme}
                        onChange={(e) => selectTheme(Number(e.target.value))}
                      >
                        {[1, 0, 2, 3].map((i) => (
                          <option value={i} key={i}>
                            {examples[i].title}
                          </option>
                        ))}
                      </select>
                    </label>
                    <p className="wb-text">Which pieces do you already own?</p>
                    <div className="wb-picks">
                      {d.pieces.map((p, i) => (
                        <button
                          key={p.kind}
                          aria-pressed={p.owned}
                          title={p.item.name}
                          onClick={() => {
                            change({
                              ...d,
                              pieces: d.pieces.map((piece, j) =>
                                j === i ? { ...piece, owned: !p.owned } : piece,
                              ),
                            });
                            if (!p.owned) event("owned");
                          }}
                        >
                          <Tile item={p.item} />
                          <span>
                            {p.owned && <Check size={14} />}
                            {p.kind}
                          </span>
                        </button>
                      ))}
                    </div>
                    {reuse}
                  </>
                )}
                <Budget d={d} change={change} />
                <details className="wb-fold" open={config.feed || undefined}>
                  <summary>
                    Sizes, date & preferences <ChevronDown size={16} />
                  </summary>
                  <Details d={d} change={change} />
                </details>
                {!photo && !canSearch && (
                  <p className="wb-text">
                    Store search is offline. Start with editable sample prices.
                  </p>
                )}
                {feedback}
                <button
                  className="wb-btn wb-wide"
                  disabled={
                    invalid ||
                    !!busy ||
                    (photo && (!file || (config.photo && !consent)))
                  }
                  onClick={() => plan(photo)}
                >
                  {photo
                    ? config.photo
                      ? "Analyze my outfit"
                      : "Plan with my photo"
                    : canSearch
                      ? "Find my outfit"
                      : "Build a sample look"}
                  <ArrowRight size={16} />
                </button>
                {message && (
                  <button
                    disabled={invalid}
                    className="wb-link"
                    onClick={manualPlan}
                  >
                    Continue with manual prices
                  </button>
                )}
              </fieldset>
            </>
          ) : (
            <>
              <div className="wb-split">
                <button
                  className="wb-small-link"
                  disabled={!!busy}
                  onClick={() => {
                    removePhoto();
                    selectTheme(d.theme);
                    setView("occasion");
                    notify("");
                    window.history.replaceState(null, "", "/create");
                    window.scrollTo({ top: 0 });
                  }}
                >
                  ← New look
                </button>
                <button
                  className="wb-small-link"
                  onClick={save}
                  disabled={!lib.loaded || invalid || !!busy}
                >
                  <Bookmark size={15} />
                  Save look
                </button>
              </div>
              <h1>
                {d.title}
                <i>.</i>
              </h1>
              <p className="wb-text">
                {t.missing.some((p) => p.item.source === "Sample")
                  ? "Sample items and prices · USD"
                  : t.missing.some((p) => p.item.source === "Listing")
                    ? "Similar listings · Confirm size and stock in store"
                    : "Your shopping plan · USD"}
              </p>
              <fieldset disabled={!!busy}>
                <Budget d={d} change={change} />
                <Totals d={d} change={change} />
                <details className="wb-fold" open={config.feed || undefined}>
                  <summary>
                    Sizes, date & preferences <ChevronDown size={16} />
                  </summary>
                  <Details d={d} change={change} />
                </details>
                {canSearch && t.missing.length > 0 && (
                  <button
                    className="wb-btn wb-wide"
                    disabled={invalid}
                    onClick={() => plan()}
                  >
                    <ShoppingBag size={17} />
                    {t.missing.some((p) => p.item.url)
                      ? "Refresh matches"
                      : "Find store matches"}
                  </button>
                )}
                {testing &&
                  config.feed &&
                  config.discovery &&
                  t.missing.length > 0 && (
                    <button
                      disabled={invalid}
                      className="wb-link"
                      onClick={() => plan(false, true)}
                    >
                      Search shopping listings instead
                    </button>
                  )}
                {feedback}
                <Rows d={d} change={change} />
                {reuse}
                <div className="wb-split">
                  <button
                    className="wb-small-link"
                    onClick={() => exportList(d)}
                  >
                    <Download size={16} />
                    Download list
                  </button>
                  <Link className="wb-small-link" href="/saved">
                    Saved looks →
                  </Link>
                </div>
                {testing && (
                  <div className="wb-offer">
                    <h3>Free test pass</h3>
                    <p>
                      {eligible
                        ? "Compare these store matches and test two garment previews."
                        : "This plan has no eligible merchant set. Test with three WearBrief sample outfits instead."}
                    </p>
                    <button
                      onClick={testPass}
                      className="wb-btn"
                      disabled={!!busy}
                    >
                      {eligible
                        ? "Open free Look Pass"
                        : "Open sample Look Pass"}
                    </button>
                  </div>
                )}
                {!testing &&
                  eligible &&
                  config.pass &&
                  (offer ? (
                    <CheckoutOffer
                      buy={buy}
                      busy={!!busy}
                      signed={lib.signed}
                    />
                  ) : (
                    <button
                      className="wb-btn ghost wb-wide"
                      onClick={() => {
                        event("compare");
                        setOffer(true);
                      }}
                    >
                      Compare looks & try on · $7
                    </button>
                  ))}
              </fieldset>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

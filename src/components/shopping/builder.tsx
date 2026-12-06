"use client";

import Image from "next/image";
import { Camera, Sparkles } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { trackGrowth } from "@/lib/growth/client";
import {
  categoryOf,
  markets,
  occasions,
  type Market,
  type Offer,
  type Plan,
} from "@/lib/shopping/types";
import { compactImage, ApiError, request } from "./client";
import { Feedback, MarketField } from "./shared";
import { PiecePicker } from "./PiecePicker";
import CompletePins, { type OwnedPiece } from "./CompletePins";
import CompleteLookPlan from "./CompleteLookPlan";
import "./shopping.css";
import "./complete-look.css";

type Wardrobe = {
  garments: OwnedPiece[];
  collections: {
    id: string;
    name: string;
    budget_cents: number | null;
    market: Market | null;
  }[];
  pins: { collection_id: string; garment_id: string }[];
  items: { collection_id: string; product_id: string | null }[];
  products: {
    id: string;
    offer_id: string | null;
    payload: Partial<Offer> & { title: string };
  }[];
};

export default function Builder({
  stylist = false,
  initialOccasion = "",
  initialDescription = "",
  initialBudget = "150",
  initialMarket = "US",
  initialDate = "",
  embedded = false,
  initialPins = "",
  collection = "",
}: {
  stylist?: boolean;
  initialOccasion?: string;
  initialDescription?: string;
  initialBudget?: string;
  initialMarket?: Market;
  initialDate?: string;
  embedded?: boolean;
  initialPins?: string;
  collection?: string;
}) {
  const initial = initialOccasion.replace(/’/g, "'");
  const [event, setEvent] = useState(
    occasions.includes(initial) ? initial : occasions[0],
  );
  const [date, setDate] = useState(initialDate);
  const [size, setSize] = useState(""),
    [prefs, setPrefs] = useState(initialDescription),
    [style, setStyle] = useState("");
  const [budget, setBudget] = useState(initialBudget),
    [market, setMarket] = useState<Market>(initialMarket);
  const [file, setFile] = useState<File | null>(null),
    [cropped, setCropped] = useState<File | null>(null),
    [consent, setConsent] = useState(false);
  const [mode, setMode] = useState<"manual" | "ai">(
    stylist || embedded || (initialDescription && !initialPins && !collection)
      ? "ai"
      : "manual",
  );
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false),
    [shopping, setShopping] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [garments, setGarments] = useState<OwnedPiece[]>([]),
    [pinIds, setPinIds] = useState<string[]>([]);
  const [closetState, setClosetState] = useState<
    "loading" | "guest" | "ready" | "unavailable"
  >("loading");
  const [sourceName, setSourceName] = useState("My outfit"),
    [notice, setNotice] = useState("");
  const [sourcePieces, setSourcePieces] = useState<Plan["pieces"]>([]);
  const [sourceOffers, setSourceOffers] = useState<Offer[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [revision, setRevision] = useState(0);
  const preparing = useRef(false);
  const planKey = useRef("");
  const forceNewPlan = () => {
    planKey.current = "";
    setPlan(null);
    setError(null);
  };
  const onCrop = useCallback((image: File | null) => {
    setCropped(image);
    setConsent(false);
    planKey.current = "";
    setPlan(null);
  }, []);
  const cur = markets[market].currency;
  const locked =
    busy || shopping || (!!collection && closetState === "loading");
  const pinned = garments.filter((item) => pinIds.includes(item.id));
  const returnParams = new URLSearchParams();
  if (collection) returnParams.set("collection", collection);
  if (initialPins) returnParams.set("pins", initialPins);
  if (initialDescription) returnParams.set("q", initialDescription);
  if (stylist && initialOccasion) returnParams.set("occasion", initialOccasion);
  const returnTo =
    (stylist ? "/stylist" : "/builder") +
    (returnParams.size ? "?" + returnParams : "");

  useEffect(() => {
    const controller = new AbortController();
    async function openCloset() {
      try {
        const response = await request<Wardrobe | { garments: OwnedPiece[] }>(
          collection ? "/api/wardrobe" : "/api/closet",
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        const items = response.garments;
        const selected = new Set(initialPins.split(",").filter(Boolean));
        let warning = "";
        if ("collections" in response) {
          const saved = response.collections.find(
            (item) => item.id === collection,
          );
          if (saved) {
            response.pins
              .filter((pin) => pin.collection_id === collection)
              .forEach((pin) => selected.add(pin.garment_id));
            if (saved.budget_cents !== null)
              setBudget(String(saved.budget_cents / 100));
            if (saved.market && saved.market in markets)
              setMarket(saved.market);
            setSourceName(saved.name);
            const ids = new Set(
              response.items
                .filter((item) => item.collection_id === collection)
                .map((item) => item.product_id),
            );
            const products = response.products.filter((product) =>
              ids.has(product.id),
            );
            const first = products.slice(0, 4);
            setSourcePieces(
              first.map(({ payload }) => ({
                label: payload.title,
                query: payload.title.slice(0, 300),
                category: payload.category || categoryOf(payload.title),
              })),
            );
            // Older product bookmarks carry a title and price only. Use their titles as editable searches.
            setSourceOffers(
              first.flatMap(({ offer_id, payload }) =>
                offer_id &&
                payload.market &&
                payload.source &&
                payload.checkedAt
                  ? [{ ...payload, id: offer_id } as Offer]
                  : [],
              ),
            );
            if (products.length > 4)
              warning =
                "The first four shopping pieces are included in this new plan.";
          } else warning = "This saved outfit is unavailable.";
        }
        if ([...selected].some((id) => !items.some((item) => item.id === id)))
          warning =
            "Some pinned garments are no longer available in your closet.";
        setGarments(items);
        setPinIds([...selected].slice(0, 12));
        setNotice(warning);
        setClosetState("ready");
      } catch (e) {
        if (controller.signal.aborted) return;
        setClosetState(
          e instanceof ApiError && e.status === 401 ? "guest" : "unavailable",
        );
      }
    }
    void openCloset();
    return () => controller.abort();
  }, [initialPins, collection, attempt]);

  async function prepare() {
    if (preparing.current) return;
    preparing.current = true;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      const key = planKey.current || crypto.randomUUID();
      planKey.current = key;
      for (const [name, value] of Object.entries({
        key,
        kind: stylist ? "stylist" : "builder",
        market,
        budget,
        description: [prefs, style].filter(Boolean).join(", "),
        event: stylist ? event : "",
        date,
        size,
      }))
        form.set(name, value);
      if (file) {
        if (!consent)
          throw new Error("Confirm permission to analyze this photo.");
        form.set("image", cropped || (await compactImage(file)));
        form.set("consent", "yes");
      }
      const data = await request<{ plan: Plan }>("/api/styling", {
        method: "POST",
        body: form,
      });
      trackGrowth("outfit_builder_used");
      setPlan(data.plan);
      setRevision((current) => current + 1);
    } catch (e) {
      setError(e as Error);
    } finally {
      setBusy(false);
      preparing.current = false;
    }
  }
  const budgetFields = (
    <div className="shop-field-grid" data-shopping-settings>
      <MarketField market={market} change={setMarket} />
      <label>
        Maximum budget · {cur}
        <input
          type="number"
          required
          min={mode === "ai" ? "0.01" : "0"}
          max="100000"
          step="0.01"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
        />
      </label>
    </div>
  );
  const closet = (
    <fieldset disabled={locked}>
      <CompletePins
        garments={garments}
        pinned={pinned}
        state={closetState}
        returnTo={returnTo}
        onToggle={(id) =>
          setPinIds((ids) =>
            ids.includes(id)
              ? ids.filter((item) => item !== id)
              : ids.length < 12
                ? [...ids, id]
                : ids,
          )
        }
        onDraft={(name) => {
          const id = "draft-" + crypto.randomUUID();
          setGarments((items) => [
            ...items,
            { id, name, category: "accessories", photoId: null },
          ]);
          setPinIds((ids) => [...ids, id]);
        }}
      />
      {closetState === "unavailable" && (
        <button
          type="button"
          className="complete-text-link"
          onClick={() => {
            setClosetState("loading");
            setAttempt((value) => value + 1);
          }}
        >
          Retry closet
        </button>
      )}
      {notice && (
        <p role="status" className="shop-hint">
          {notice}
        </p>
      )}
    </fieldset>
  );
  return (
    <div
      className={
        embedded ? "shop-page acquisition-embed" : "page-shell shop-page"
      }
    >
      {!embedded && (
        <header className="shop-heading">
          <p className="eyebrow">
            {stylist ? "The occasion edit" : "The outfit builder"}
          </p>
          <h1>
            {stylist ? (
              <>
                Dress for the <i>occasion.</i>
              </>
            ) : (
              <>
                Complete My <i>Look</i>
              </>
            )}
          </h1>
          <p>
            {stylist
              ? "Plan an outfit around your event, your taste and your budget."
              : "Start with clothes you own. Find the missing pieces within your budget and save the outfit to wear again."}
          </p>
        </header>
      )}
      <div className={embedded ? undefined : "shop-studio"}>
        {!embedded && (
          <div className="shop-studio-photo">
            <Image
              src={
                stylist
                  ? "/editorial/holiday-party.webp"
                  : "/editorial/winter-edit.webp"
              }
              alt={
                stylist
                  ? "A burgundy velvet party look"
                  : "A camel coat styled with a burgundy bag"
              }
              fill
              sizes="(max-width:700px) 100vw, 40vw"
              priority
            />
          </div>
        )}
        <div className="shop-panel">
          {!stylist && (
            <div className="shop-tabs" aria-label="Planning method">
              <button
                type="button"
                disabled={locked}
                aria-pressed={mode === "manual"}
                onClick={() => setMode("manual")}
              >
                Plan it myself
              </button>
              <button
                type="button"
                disabled={locked}
                aria-pressed={mode === "ai"}
                onClick={() => setMode("ai")}
              >
                Use AI inspiration
              </button>
            </div>
          )}
          {mode === "manual" ? (
            <fieldset disabled={locked}>
              <legend>Shopping budget</legend>
              {budgetFields}
              <label>
                Needed by <small>(optional)</small>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
            </fieldset>
          ) : (
            <form
              onChange={(e) => {
                if (
                  e.target instanceof Element &&
                  e.target.closest("[data-shopping-settings]")
                )
                  planKey.current = "";
                else forceNewPlan();
              }}
              onSubmit={(e) => {
                e.preventDefault();
                void prepare();
              }}
            >
              <fieldset disabled={locked}>
                <legend>
                  {stylist ? "Your occasion" : "Your inspiration"}
                </legend>
                {stylist && (
                  <div className="shop-field-grid">
                    <label>
                      Event
                      <select
                        value={event}
                        onChange={(e) => setEvent(e.target.value)}
                      >
                        {occasions.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <label data-shopping-settings>
                      Event date
                      <input
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        type="date"
                        required
                      />
                    </label>
                  </div>
                )}
                {!stylist && (
                  <>
                    <label className="shop-file">
                      <span>
                        <Camera size={16} /> Inspiration photo{" "}
                        <small>(optional)</small>
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={(e) => {
                          setFile(e.target.files?.[0] ?? null);
                          setCropped(null);
                          setConsent(false);
                        }}
                      />
                    </label>
                    {file && <PiecePicker file={file} onChange={onCrop} />}
                    {file && (
                      <label className="shop-check">
                        <input
                          type="checkbox"
                          required
                          checked={consent}
                          onChange={(e) => setConsent(e.target.checked)}
                        />
                        I have permission for Gemini to analyze this photo for
                        clothing ideas.
                      </label>
                    )}
                  </>
                )}
                <label>
                  {stylist ? "Clothing preferences" : "Describe the look"}
                  <textarea
                    value={prefs}
                    onChange={(e) => setPrefs(e.target.value)}
                    maxLength={450}
                    required={!stylist && !file}
                    rows={3}
                    placeholder={
                      stylist
                        ? "A comfortable heel, long sleeves…"
                        : "A camel coat, dark knit and burgundy bag…"
                    }
                  />
                </label>
                <div className="shop-field-grid">
                  <label>
                    Style preference
                    <input
                      value={style}
                      onChange={(e) => setStyle(e.target.value)}
                      maxLength={100}
                      placeholder="Minimal, classic…"
                    />
                  </label>
                  <label>
                    Preferred size <small>(optional)</small>
                    <input
                      value={size}
                      onChange={(e) => setSize(e.target.value)}
                      maxLength={60}
                      placeholder="e.g. M, US 8"
                    />
                  </label>
                </div>
                {budgetFields}
                <button type="submit" className="button">
                  <Sparkles size={16} />
                  {busy ? "Working…" : "Create shopping list"}
                </button>
                <p className="shop-hint">
                  Included with paid styling plans. Review the search credit
                  total before shopping.
                </p>
              </fieldset>
            </form>
          )}
          {closet}
        </div>
      </div>
      <Feedback error={error} />
      {busy && (
        <p role="status" className="shop-status">
          Reading your styling preferences…
        </p>
      )}
      {mode === "ai" && plan && (
        <div className="shop-section-head">
          <p className="eyebrow">Your shopping list</p>
          <h2>{plan.name}</h2>
        </div>
      )}
      {(mode === "manual" || plan) && closetState !== "loading" && (
        <CompleteLookPlan
          key={mode + String(mode === "ai" ? revision : "")}
          initialPlan={
            mode === "ai" && plan
              ? plan
              : { name: sourceName, pieces: sourcePieces }
          }
          initialOffers={sourceOffers}
          copy={!!collection}
          pinned={pinned}
          market={market}
          budget={budget}
          date={date}
          disabled={locked}
          guest={
            closetState === "guest" ||
            pinned.some((item) => item.id.startsWith("draft-"))
          }
          onWorking={setShopping}
          returnTo={returnTo}
        />
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { search } from "@/components/shopping/client";
import { message, postJson, requestJson } from "@/components/wardrobe/client";
import { money } from "@/lib/shopping/types";
import type {
  OutfitWatchState,
  WatchAlert,
  WatchPiece,
} from "@/lib/watches/types";

const endpoint = "/api/watches";
const changed = "wearit-price-watch-changed";
const notifyInbox = () => window.dispatchEvent(new Event(changed));

// Reloads and duplicate clicks within the same window reuse the same paid job.
async function checkKey(id: string) {
  const windowId = Math.floor(Date.now() / (30 * 60 * 1000));
  const input = new TextEncoder().encode(
    "wearit-price-watch:" + id + ":" + windowId,
  );
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", input),
  ).slice(0, 16);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

export default function OutfitWatch({
  collectionId,
}: {
  collectionId: string;
}) {
  return <WatchPanel key={collectionId} collectionId={collectionId} />;
}

function WatchPanel({ collectionId }: { collectionId: string }) {
  const [state, setState] = useState<OutfitWatchState | null>(null);
  const [target, setTarget] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const url = endpoint + "?collectionId=" + collectionId;
  async function load() {
    const result = await requestJson<OutfitWatchState>(url);
    setState(result);
    setTarget(
      result.targetCents === null ? "" : (result.targetCents / 100).toFixed(2),
    );
    return result;
  }
  async function run(work: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setStatus("");
    try {
      await work();
    } catch (e) {
      setStatus(message(e));
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  async function recheck(piece: WatchPiece) {
    const form = new FormData();
    form.set("key", await checkKey(piece.id));
    form.set("market", piece.market);
    if (piece.refreshOfferId) {
      form.set("mode", "compare");
      form.set("offerId", piece.refreshOfferId);
    } else {
      form.set("mode", "text");
      form.set("query", (piece.title + " " + piece.merchant).slice(0, 300));
    }
    setStatus("Checking " + piece.title + "…");
    await search(form, setStatus);
    const result = await load();
    const updated = result.pieces.find((p) => p.id === piece.id);
    setStatus(
      updated && Date.parse(updated.checkedAt) > Date.parse(piece.checkedAt)
        ? "Received a newer quote for this listing."
        : "No newer quote for this exact listing. The last observed price is shown.",
    );
    notifyInbox();
  }
  return (
    <details
      className="room-details"
      onToggle={(e) => {
        if (e.currentTarget.open)
          void run(async () => {
            await load();
          });
      }}
    >
      <summary>Watch outfit price</summary>
      {!state && busy && <p>Loading prices…</p>}
      {state?.reason && <p>{state.reason}</p>}
      {state && !state.reason && (
        <>
          <p>
            Get an alert here when your shopping items total your target or
            less. Owned pieces cost zero. The target uses listed item prices
            before any extra shipping or tax.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await postJson(endpoint, {
                  action: "watch",
                  collectionId,
                  targetCents: Math.round(Number(target) * 100),
                });
                await load();
                notifyInbox();
                setStatus("Price watch saved.");
              });
            }}
          >
            <label className="room-field">
              Outfit target ({state.currency})
              <input
                type="number"
                min="0.01"
                max="100000"
                step="0.01"
                required
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                placeholder="100.00"
              />
            </label>
            <div className="room-actions">
              <button className="button secondary" disabled={busy}>
                {state.targetCents === null
                  ? "Watch this outfit"
                  : "Update target"}
              </button>
              {state.targetCents !== null && (
                <button
                  type="button"
                  className="room-link"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await postJson(endpoint, {
                        action: "stop",
                        collectionId,
                      });
                      await load();
                      notifyInbox();
                      setStatus("Price watch stopped.");
                    })
                  }
                >
                  Stop watching
                </button>
              )}
            </div>
          </form>
          {state.targetCents !== null && (
            <>
              <p>
                Last observed subtotal{" "}
                <strong>
                  {money(
                    state.pieces.reduce((total, p) => total + p.priceCents, 0),
                    state.currency,
                  )}
                </strong>
              </p>
              <p>
                Your shopping searches update matching listings. An alert
                requires a quote from the past 24 hours for every item. Changing
                shopping items stops this watch.
              </p>
              <ul>
                {state.pieces.map((piece) => (
                  <li key={piece.id}>
                    <strong>{piece.title}</strong> · {piece.merchant} ·{" "}
                    {money(piece.priceCents, state.currency)}
                    <br />
                    <small>
                      Seen {new Date(piece.checkedAt).toLocaleString()}
                    </small>{" "}
                    <button
                      className="room-link"
                      type="button"
                      disabled={busy}
                      onClick={() => void run(() => recheck(piece))}
                    >
                      Check price · up to 1 search credit
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {status && <p role="status">{status}</p>}
    </details>
  );
}

export function WatchInbox({ revision }: { revision?: unknown }) {
  const [alerts, setAlerts] = useState<WatchAlert[]>([]);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let sequence = 0;
    async function load() {
      const token = ++sequence;
      try {
        const response = await requestJson<{ alerts: WatchAlert[] }>(endpoint, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted && token === sequence) {
          setAlerts(response.alerts);
          setProblem("");
        }
      } catch (e) {
        if (!controller.signal.aborted && token === sequence)
          setProblem(message(e));
      }
    }
    void load();
    window.addEventListener(changed, load);
    window.addEventListener("focus", load);
    return () => {
      controller.abort();
      window.removeEventListener(changed, load);
      window.removeEventListener("focus", load);
    };
  }, [revision]);
  if (!alerts.length && !problem) return null;
  return (
    <section className="room-details" aria-label="Outfit price alerts">
      <h2>Outfit price alerts</h2>
      {problem && <p role="status">{problem}</p>}
      {alerts.map((alert) => (
        <p key={alert.id}>
          <strong>{alert.name}</strong> reached{" "}
          {money(alert.totalCents, alert.currency)} against your{" "}
          {money(alert.targetCents, alert.currency)} target
          {" on "}
          {new Date(alert.createdAt).toLocaleDateString()}.{" "}
          <button
            className="room-link"
            onClick={async () => {
              try {
                await postJson(endpoint, { action: "dismiss", id: alert.id });
                notifyInbox();
              } catch (e) {
                setProblem(message(e));
              }
            }}
          >
            Dismiss
          </button>
        </p>
      ))}
    </section>
  );
}

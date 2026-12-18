"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Check, RefreshCw } from "lucide-react";
import type { testSummary, Service } from "@/lib/outfits/testing";
import type { settings } from "@/lib/outfits/server";
import { api, note } from "./library";
import styles from "./AdminTesting.module.css";

function money(n: number) {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 3,
  });
}

export function AdminTesting({
  enabled,
  summary,
  config,
  fitting,
  shopping,
  rates,
}: {
  enabled: boolean;
  summary: ReturnType<typeof testSummary> | null;
  config: ReturnType<typeof settings>;
  fitting: boolean;
  shopping: string;
  rates: Record<Service, number>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: "switch" | "sample") {
    setBusy(true);
    setError("");
    try {
      const result = await api("testing", { action, enabled: !enabled });
      // Discard cached customer-mode pages after a session change.
      if (action === "switch") window.location.reload();
      else window.location.assign(result.url);
    } catch (e) {
      setError(note(e));
      setBusy(false);
    }
  }
  const services = [
    ["photo", "Photo analysis", "Gemini", config.photo],
    ["shop", "Store search", shopping, config.discovery],
    ["fitting", "Virtual try-on", "fal", fitting],
  ] as const;
  return (
    <section className={styles.panel} aria-labelledby="testing-heading">
      <div className={styles.top}>
        <div>
          <span className={styles.kicker}>
            Owner only · {enabled ? "On" : "Off"}
          </span>
          <h2 id="testing-heading">Admin testing</h2>
        </div>
        <button
          role="switch"
          aria-checked={enabled}
          aria-label="Admin testing mode"
          className="wb-btn"
          disabled={busy || (!summary && !enabled)}
          onClick={() => run("switch")}
        >
          {enabled ? "Return to customer mode" : "Enable admin testing"}
        </button>
      </div>
      <p>
        Test Look Pass for free, with separate saves and no Stripe checkout.
        Live providers can charge WearBrief. This browser returns to customer
        mode after 12 hours or sign-out.
      </p>
      {summary ? (
        <>
          <div className={styles.balance}>
            <div className={styles.top}>
              <strong>{money(summary.limit - summary.used)} left today</strong>
              <button
                className="wb-small-link"
                onClick={() => window.location.reload()}
              >
                <RefreshCw size={14} /> Refresh
              </button>
            </div>
            <progress
              max={summary.limit}
              value={summary.used}
              aria-label="Daily test allowance reserved"
            />
            <small>
              {money(summary.used)} of {money(summary.limit)} reserved · Resets
              at 00:00 UTC
            </small>
          </div>
          <div className={styles.services}>
            {services.map(([key, name, provider, configured]) => {
              const { calls, micros, errors } = summary.usage[key];
              return (
                <div key={key}>
                  <strong>{name}</strong>
                  <small>
                    {provider} ·{" "}
                    {configured ? (
                      <>
                        <Check size={13} /> Configured
                      </>
                    ) : (
                      "Setup needed"
                    )}
                  </small>
                  <span>{money(micros / 1e6)} reserved</span>
                  <small>
                    {calls} requests · {errors} errors
                  </small>
                  {configured && (
                    <small>
                      {money(rates[key])} per{" "}
                      {key === "shop" ? "piece" : "request"}
                    </small>
                  )}
                </div>
              );
            })}
          </div>
          <p>
            Reservations include failed attempts. Actual provider invoices may
            differ.{" "}
            {config.feed
              ? "Eligible store matches can open a free test pass."
              : "No merchant catalog is configured. The sample pass uses WearBrief garments and sample prices."}
          </p>
          {enabled && (
            <div className={styles.links}>
              <Link prefetch={false} className="wb-btn" href="/create">
                Plan an outfit <ArrowUpRight size={16} />
              </Link>
              {config.photo && (
                <Link
                  prefetch={false}
                  className="wb-btn ghost"
                  href="/create?start=photo"
                >
                  Analyze a photo
                </Link>
              )}
              <button
                className="wb-btn ghost"
                disabled={busy}
                onClick={() => run("sample")}
              >
                Open sample Look Pass
              </button>
              {summary.latest && (
                <Link
                  prefetch={false}
                  className="wb-small-link"
                  href={"/create?testPass=" + summary.latest}
                >
                  Resume last test
                </Link>
              )}
            </div>
          )}
        </>
      ) : (
        <p role="alert">
          Testing storage unavailable. Check the Supabase service key and
          platform tables.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

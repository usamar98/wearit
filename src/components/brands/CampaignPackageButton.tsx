"use client";

import { useEffect, useState } from "react";
import { trackGrowth } from "@/lib/growth/client";

export default function CampaignPackageButton({
  workspace,
  campaign,
  revision,
}: {
  workspace: string;
  campaign: string;
  revision: number;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<
    { id: string; created_at: string; revision_hash: string }[] | null
  >(null);
  const [open, setOpen] = useState(false),
    [refresh, setRefresh] = useState(0),
    [historyError, setHistoryError] = useState(false);
  useEffect(() => {
    const onExport = (e: Event) => {
      const event = e as CustomEvent<{ campaign: string; workspace: string }>;
      if (
        event.detail.campaign === campaign &&
        event.detail.workspace === workspace
      )
        setRefresh((v) => v + 1);
    };
    window.addEventListener("wearbrief:campaign-export", onExport);
    return () =>
      window.removeEventListener("wearbrief:campaign-export", onExport);
  }, [campaign, workspace]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch(
      "/api/brands/campaign-exports?" +
        new URLSearchParams({ workspace, campaign }),
      { cache: "no-store", signal: controller.signal },
    )
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const body = await r.json();
        if (!controller.signal.aborted) {
          setHistory(body.history);
          setHistoryError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setHistoryError(true);
      });
    return () => controller.abort();
  }, [campaign, workspace, open, refresh]);
  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const { downloadCampaignPackage } = await import(
        "@/lib/brands/download-campaign-package"
      );
      await downloadCampaignPackage(workspace, campaign);
      trackGrowth(
        "brand_campaign_exported",
        campaign + "-" + revision + "-zip",
      );
      setMessage("Campaign ZIP downloaded.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not download the campaign. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button
        type="button"
        className="brand-primary"
        disabled={busy}
        onClick={save}
      >
        {busy ? "Preparing campaign ZIP…" : "Download campaign ZIP"}
      </button>
      <p>Unzip the package and open <strong>index.html</strong> to review the approved creative offline. The placement sheet lists filenames and export sizes.</p>
      <p role="status" aria-live="polite">
        {message}
      </p>
      <details onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>Recent ZIP exports</summary>
        {historyError ? (
          <p>Export history is temporarily unavailable.</p>
        ) : history === null ? (
          <p>Loading export history…</p>
        ) : history.length ? (
          <ul>
            {history.map((row) => (
              <li key={row.id}>
                <time dateTime={row.created_at}>
                  {new Date(row.created_at).toLocaleString()}
                </time>{" "}
                · revision {row.revision_hash.slice(0, 8)}
              </li>
            ))}
          </ul>
        ) : (
          <p>No recorded ZIP exports for this campaign.</p>
        )}
      </details>
    </div>
  );
}

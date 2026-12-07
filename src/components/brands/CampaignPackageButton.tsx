"use client";

import { useState } from "react";
import { trackGrowth } from "@/lib/growth/client";

export default function CampaignPackageButton({ workspace, campaign, revision }: {
  workspace: string; campaign: string; revision: number;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const { downloadCampaignPackage } = await import("@/lib/brands/download-campaign-package");
      await downloadCampaignPackage(workspace, campaign);
      trackGrowth("brand_campaign_exported", campaign + "-" + revision + "-zip");
      setMessage("Campaign ZIP downloaded.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not download the campaign. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button type="button" className="brand-primary" disabled={busy} onClick={save}>
        {busy ? "Preparing campaign ZIP…" : "Download campaign ZIP"}
      </button>
      <p role="status" aria-live="polite">{message}</p>
    </div>
  );
}

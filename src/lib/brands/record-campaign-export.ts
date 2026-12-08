export async function recordCampaignExport(
  workspace: string,
  campaign: string,
  revision: string,
) {
  // The ZIP has already been delivered to the browser. Optional history must never invalidate it.
  try {
    const response = await fetch("/api/brands/campaign-exports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspace,
        campaign,
        revision,
        id: crypto.randomUUID(),
      }),
      signal: AbortSignal.timeout(3500),
    });
    if (response.ok)
      window.dispatchEvent(
        new CustomEvent("wearbrief:campaign-export", {
          detail: { workspace, campaign },
        }),
      );
  } catch {
    /* The completed file remains available when the history service is offline. */
  }
}

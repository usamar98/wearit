"use client";

import { useAdvancedStudioJobs } from "./useAdvancedStudioJobs";

export function useMicroGeneration(workspace: string, campaign: string, model: "standard" | "video-standard", sourceId: string) {
  const studio = useAdvancedStudioJobs(workspace, model, campaign, undefined, sourceId);
  const job = studio.history.jobs.find(item =>
    item.campaignId === campaign && item.modelKey === model && item.sourceId === sourceId &&
    (model !== "standard" || item.onModelLook === true));

  async function submit(payload: object) {
    if (studio.loading || !studio.history.quotes.length ||
        (job && job.state !== "completed" && job.state !== "failed")) return false;
    // Two tabs confirming the same stage or retrying after a lost response reserve one job.
    // A fresh render after a terminal job is a distinct, explicitly confirmed attempt.
    const stage = [workspace, campaign, model, sourceId, job?.id ?? "first"].join("/");
    const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(stage)));
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
    const key = [hex.slice(0, 8), hex.slice(8, 12), "4" + hex.slice(13, 16), "a" + hex.slice(17, 20), hex.slice(20, 32)].join("-");
    return studio.submit(payload, key);
  }
  return { ...studio, job, submit };
}

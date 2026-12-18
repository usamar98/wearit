"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { assetUrl } from "@/lib/brands/content";
import type { PublicJob, StudioQuote, GarmentReview } from "@/lib/brands/fal-contract";
import type { AdvancedTool } from "@/lib/brands/advanced-tools";

export type StudioPricing = {
  quotes: StudioQuote[];
  generationCredits?: number;
  complimentary?: boolean;
};
type History = StudioPricing & { jobs: PublicJob[] };

export async function studioRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...options });
  if (!response.ok) {
    const reason = await response.json().catch(() => null);
    throw new Error(reason?.error || "The studio could not complete this request. Please try again.");
  }
  return response.json() as Promise<T>;
}

async function generateRequest<T>(payload: object) {
  return studioRequest<T>("/api/brands/generate", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
}

async function signatureOf(payload: object) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function useAdvancedStudioJobs(workspace: string, tool: AdvancedTool["key"] | "standard" | "video-standard" | "studio", campaign?: string, pricing?: StudioPricing, sourceId?: string) {
  const router = useRouter();
  const [history, setHistory] = useState<History>({ quotes: [], ...pricing, jobs: [] });
  const [selectedId, selectJob] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const version = useRef(0);
  const pending = useRef<{ signature: string; key: string } | null>(null);
  const query = new URLSearchParams({ workspace, ...(tool !== "studio" && {model: tool}), ...(campaign ? { campaign } : {}), ...(sourceId ? { source: sourceId } : {}) });
  const endpoint = "/api/brands/generate?" + query;
  const storageKey = "wearbrief:studio-request:" + workspace + ":" + tool + ":" + (campaign ?? "");

  const load = useCallback(async (signal?: AbortSignal) => {
    const current = ++version.current;
    const data = await studioRequest<History>(endpoint, { signal });
    if (current === version.current && !signal?.aborted) setHistory(data);
  }, [endpoint]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .catch((e: Error) => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [load]);

  const rememberJob = useCallback((job: PublicJob) => {
    version.current++;
    setHistory(old => {
      const previous = old.jobs.find(item => item.id === job.id);
      return { ...old, jobs: [{ ...previous, ...job }, ...old.jobs.filter(item => item.id !== job.id)]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
    });
  }, []);

  const refreshJob = useCallback(async (id: string) => {
    const { job } = await generateRequest<{ job: PublicJob }>({ action: "refresh", workspaceId: workspace, jobId: id });
    rememberJob(job);
    if (job.state === "completed" || job.state === "failed") {
      await load();
      router.refresh();
    }
  }, [workspace, rememberJob, load, router]);

  const active = history.jobs.filter(job => (!sourceId || job.sourceId === sourceId) &&
    (job.state === "processing" || job.state === "queued")).map(job => job.id).join(",");
  useEffect(() => {
    if (!active) return;
    const ids = active.split(",");
    let index = 0;
    let disposed = false;
    let polling = false;
    const interval = window.setInterval(async () => {
      if (polling || locked.current || document.visibilityState !== "visible") return;
      polling = true;
      try { await refreshJob(ids[index++ % ids.length]); }
      catch (cause) { if (!disposed) setError(cause instanceof Error ? cause.message : "Could not refresh the result."); }
      finally { polling = false; }
    }, 10000);
    return () => { disposed = true; window.clearInterval(interval); };
  }, [active, refreshJob]);

  async function action(run: () => Promise<void>) {
    if (locked.current) return false;
    locked.current = true;
    setBusy(true);
    setError("");
    try { await run(); return true; }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The request could not be completed."); return false; }
    finally { locked.current = false; setBusy(false); }
  }

  async function submit(payload: object, requestKey?: string) {
    return action(async () => {
      const signature = await signatureOf(payload);
      try { pending.current ??= JSON.parse(sessionStorage.getItem(storageKey) || "null"); } catch {}
      if (requestKey) {
        pending.current = { signature, key: requestKey };
      } else if (pending.current?.signature !== signature || !pending.current?.key) {
        pending.current = { signature, key: crypto.randomUUID() };
      }
      try { sessionStorage.setItem(storageKey, JSON.stringify(pending.current)); } catch {}
      const { job } = await generateRequest<{ job: PublicJob }>({ ...payload, requestKey: pending.current.key });
      rememberJob(job);
      selectJob(job.id);
      pending.current = null;
      try { sessionStorage.removeItem(storageKey); } catch {}
      // A successful submission stays visible when a follow-up history request fails.
      try { await load(); } catch {}
    });
  }
  async function review(job: PublicJob, command: object) {
    return action(async () => {
      if (!job.assetId) return;
      const result = await studioRequest<{ approved: boolean; review?: GarmentReview | null }>(assetUrl(workspace, job.assetId), {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command),
      });
      rememberJob({ ...job, ...result });
      router.refresh();
    });
  }
  return {
    history, busy, loading, error, selectJob, submit, review, action, reloadHistory:load,
    selected: selectedId === null ? history.jobs[0] : history.jobs.find(item => item.id === selectedId),
    refresh: (id?: string) => action(() => id ? refreshJob(id) : load()),
  };
}

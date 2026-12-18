"use client";
import { useState, useEffect } from "react";
import { draftSchema, type Draft, downloadText } from "@/lib/outfits/model";
const key = "wearbrief:device:looks:1";
export const draftKey = "wearbrief:current:1";
type Order = { id: string } & (
  | { testing: true; created: string }
  | { testing?: false; paid_at: string }
);
export function event(action: string) {
  if (
    process.env.NEXT_PUBLIC_GROWTH_ANALYTICS_ENABLED !== "true" ||
    navigator.doNotTrack === "1"
  )
    return;
  try {
    const visitor = localStorage.getItem("wb:visitor") || crypto.randomUUID();
    localStorage.setItem("wb:visitor", visitor);
    void fetch("/api/outfits/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visitor, action }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}
export async function api(
  path: string,
  body?: FormData | Record<string, unknown>,
) {
  const r = await fetch(
    "/api/outfits/" + path,
    body
      ? {
          method: "POST",
          ...(body instanceof FormData
            ? { body }
            : {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
              }),
        }
      : { cache: "no-store" },
  );
  const response = await r.json();
  if (!r.ok) throw Error(response.error || "Please try again.");
  return response;
}
export function note(e: unknown) {
  return e instanceof Error ? e.message : "Please try again.";
}
export function stash(d: Draft, eligible = false) {
  try {
    sessionStorage.setItem(draftKey, JSON.stringify({ draft: d, eligible }));
  } catch {}
}
export function localDraft() {
  try {
    const state = JSON.parse(sessionStorage.getItem(draftKey) || "null");
    if (state)
      return {
        draft: draftSchema.parse(state.draft),
        eligible: !!state.eligible,
      };
  } catch {}
}
export function exportList(d: Draft) {
  const url = URL.createObjectURL(
    new Blob([downloadText(d)], { type: "text/plain;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.download = "wearbrief-shopping-list.txt";
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function useLibrary() {
  const [device, setDevice] = useState<Draft[]>([]);
  const [cloud, setCloud] = useState<Draft[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [signed, setSigned] = useState(false);
  const [testing, setTesting] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const s = await fetch("/api/auth/status", { cache: "no-store" }).then(
          (r) => r.json(),
        );
        if (!alive) return;
        setSigned(s.signedIn);
        if (s.signedIn) {
          const r = await api("saved");
          if (!alive) return;
          setCloud(draftSchema.array().parse(r.looks));
          setTesting(!!r.testing);
          setOrders(r.passes);
        }
      } catch {
        if (alive)
          setMessage(
            "Couldn’t sync your account. Device saves are still available.",
          );
      } finally {
        if (alive) {
          try {
            setDevice(
              draftSchema
                .array()
                .parse(JSON.parse(localStorage.getItem(key) || "[]")),
            );
          } catch {}
          setLoaded(true);
        }
      }
    }
    void load();
    return () => {
      alive = false;
    };
  }, []);
  function write(items: Draft[]) {
    localStorage.setItem(key, JSON.stringify(items));
    setDevice(items);
  }
  async function save(d: Draft) {
    const draft = draftSchema.parse(d);
    if (signed) {
      await api("saved", { draft, testing });
      setCloud((v) => [draft, ...v.filter((l) => l.id !== draft.id)]);
    } else
      write([draft, ...device.filter((l) => l.id !== draft.id)].slice(0, 50));
    event("save");
  }
  async function remove(d: Draft) {
    if (cloud.some((l) => l.id === d.id)) {
      await api("saved", { remove: d.id, testing });
      setCloud((v) => v.filter((l) => l.id !== d.id));
    }
    if (!testing) write(device.filter((l) => l.id !== d.id));
  }
  const looks = [
    ...cloud,
    ...(testing ? [] : device.filter((d) => !cloud.some((l) => l.id === d.id))),
  ];
  return {
    looks,
    cloud,
    orders,
    signed,
    testing,
    loaded,
    message,
    save,
    remove,
  };
}

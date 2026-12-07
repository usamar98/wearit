"use client";
import { entryChannel, growthEnabled, type BrowserEvent } from "./events";

export function readCookie(name: string) {
  return document.cookie
    .split("; ")
    .find((part) => part.startsWith(name + "="))
    ?.slice(name.length + 1);
}
function setCookie(name: string, value: string, age: number) {
  document.cookie =
    name +
    "=" +
    value +
    "; Path=/; SameSite=Lax; Max-Age=" +
    age +
    (location.protocol === "https:" ? "; Secure" : "");
}
export function privacySignal() {
  return (
    navigator.doNotTrack === "1" ||
    Boolean(
      (navigator as Navigator & { globalPrivacyControl?: boolean })
        .globalPrivacyControl,
    )
  );
}
export function mayMeasure() {
  return (
    growthEnabled && !privacySignal() && readCookie("wearit_measure") === "yes"
  );
}
type Landing = { visitor: string; session: string; page: string };
type Start = {
  visitor: string;
  session: string;
  page: string;
  ready: Promise<boolean>;
};
const storageKey = "wearit_growth_landing";
let memory: Landing | null = null;
let starting: Start | null = null;
let stopWatching: (() => void) | null = null;

function lastLanding(visitor: string): Landing | null {
  if (memory?.visitor === visitor) return memory;
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey) || "null");
    if (
      value?.visitor === visitor &&
      typeof value.session === "string" &&
      typeof value.page === "string" &&
      value.page.length <= 120 &&
      /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/.test(value.page)
    )
      return value;
  } catch {
    /* Some browsers disable session storage. */
  }
  return null;
}
function remember(landing: Landing | null) {
  memory = landing;
  try {
    if (landing) sessionStorage.setItem(storageKey, JSON.stringify(landing));
    else sessionStorage.removeItem(storageKey);
  } catch {
    /* The in-memory fallback lasts for this document. */
  }
}
function publicLabel(path: string) {
  return (
    [
      ...document.querySelectorAll<HTMLMetaElement>(
        'meta[name="wearit-public-page"]',
      ),
    ].find((tag) => tag.content === path)?.content || null
  );
}
// Next can stream the new metadata after the pathname effect during a client transition.
function watchForLabel(path: string) {
  stopWatching?.();
  const observer = new MutationObserver(() => {
    if (location.pathname !== path || !mayMeasure()) {
      stop();
      return;
    }
    if (publicLabel(path)) {
      stop();
      trackGrowth("landing_visit");
    }
  });
  const timer = window.setTimeout(stop, 4500);
  function stop() {
    observer.disconnect();
    window.clearTimeout(timer);
    if (stopWatching === stop) stopWatching = null;
  }
  stopWatching = stop;
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["content"],
  });
}
export async function setMeasurement(allow: boolean) {
  if (!allow || privacySignal()) {
    setCookie("wearit_measure", "no", 15552000);
    stopWatching?.();
    remember(null);
    const pending = starting;
    starting = null;
    if (pending) await pending.ready;
    if (readCookie("wearit_visitor")) {
      // Keep the identifier for a retry if the first-party deletion service is offline.
      const result = await fetch("/api/growth", {
        method: "DELETE",
        credentials: "same-origin",
        referrerPolicy: "no-referrer",
      }).catch(() => null);
      if (!result?.ok)
        throw new Error(
          "Measurement is off. Retry to remove the stored visit history.",
        );
    }
    for (const name of ["wearit_visitor", "wearit_session"])
      setCookie(name, "", 0);
    return;
  }
  setCookie("wearit_measure", "yes", 15552000);
}
function currentChannel() {
  const query = new URLSearchParams(location.search);
  const medium = query.get("utm_medium")?.toLowerCase();
  return medium === "organic"
    ? "organic"
    : entryChannel(
        document.referrer,
        query.has("utm_source") || query.has("ref") || query.has("gclid"),
        location.origin,
      );
}
type Channel = ReturnType<typeof currentChannel>;
async function send(
  name: BrowserEvent,
  visitor: string,
  session: string,
  page: string | null,
  channel: Channel,
  key?: string,
) {
  const jobEvent = [
    "tryon_started",
    "tryon_completed",
    "search_started",
    "search_completed",
  ].includes(name);
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(
      (jobEvent ? "job" : visitor) +
        "/" +
        name +
        "/" +
        (key ||
          (name === "landing_visit"
            ? session + "/" + page
            : crypto.randomUUID())),
    ),
  );
  const eventId = Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  if (
    !mayMeasure() ||
    readCookie("wearit_visitor") !== visitor ||
    readCookie("wearit_session") !== session
  )
    return false;
  const response = await fetch("/api/growth", {
    method: "POST",
    credentials: "same-origin",
    referrerPolicy: "no-referrer",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, key: eventId, page: page || null, channel,
      ...(name==="landing_visit" && page===location.pathname && (page==="/brands"||page.startsWith("/brands/")) ? {attribution:brandAttribution(location.search)} : {}) }),
  });
  return response.ok;
}
function brandAttribution(query:string) {
  const params=new URLSearchParams(query);
  const code=(key:string)=>{const raw=params.get(key);return raw&&/^[A-Za-z0-9_-]{1,80}$/.test(raw)?raw:null;};
  return {source:code("utm_source"),medium:code("utm_medium"),campaign:code("utm_campaign"),referral:code("ref")};
}
export function trackGrowth(name: BrowserEvent, key?: string) {
  if (!mayMeasure()) return;
  const page = publicLabel(location.pathname);
  if (name === "landing_visit" && !page) {
    watchForLabel(location.pathname);
    return;
  }
  if (page) stopWatching?.();
  const visitor = readCookie("wearit_visitor") || crypto.randomUUID();
  const oldSession = readCookie("wearit_session");
  const cached = lastLanding(visitor);
  const source = page || cached?.page;
  if (!source && !oldSession) return;
  const session = oldSession || crypto.randomUUID();
  setCookie("wearit_visitor", visitor, 15552000);
  setCookie("wearit_session", session, 1800);
  const channel = page ? currentChannel() : "direct";
  let first =
    starting?.visitor === visitor && starting.session === session
      ? starting
      : null;
  if (!first && cached?.session !== session && source) {
    // Refreshes and concurrent actions share the same idempotent landing and wait for its acknowledgement.
    const entryChannel =
      name !== "landing_visit" && (!page || cached) ? "direct" : channel;
    const ready = send("landing_visit", visitor, session, source, entryChannel)
      .then((ok) => {
        if (
          ok &&
          mayMeasure() &&
          readCookie("wearit_visitor") === visitor &&
          readCookie("wearit_session") === session
        )
          remember({ visitor, session, page: source });
        return ok;
      })
      .catch(() => false);
    first = { visitor, session, page: source, ready };
    starting = first;
    void ready.then(() => {
      if (starting === first) starting = null;
    });
  }
  if (
    name === "landing_visit" &&
    (first?.page === page ||
      (cached?.session === session && cached?.page === page))
  )
    return;
  void (async () => {
    if (first && !(await first.ready)) return;
    if (
      (await send(name, visitor, session, page, channel, key)) &&
      name === "landing_visit" &&
      page &&
      mayMeasure() &&
      readCookie("wearit_session") === session
    )
      remember({ visitor, session, page });
  })().catch(() => {});
}

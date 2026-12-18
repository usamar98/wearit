const accountDestinations = new Set(["/personal", "/create","/saved","/account", "/account/settings", "/billing", "/pricing", "/brands/billing", "/brands/pricing", "/brands/dashboard"]);

/** Preserve checkout intent and direct old product links to the account home. */
export function safeNext(value: unknown) {
  const fallback = "/account";
  if (typeof value !== "string" || value.length > 1800 || !/^\/(?!\/)/.test(value) || value.includes("\\")) return fallback;
  const origin = "https://wearit.invalid";
  try {
    const url = new URL(value, origin);
    const path = url.pathname.replace(/\/$/, "");
    if (url.origin !== origin || !accountDestinations.has(path)) return fallback;
    return path + url.search + url.hash;
  } catch {
    return fallback;
  }
}

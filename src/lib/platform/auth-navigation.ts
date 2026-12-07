/** Keep account returns on WearBrief, including nested product and campaign queries. */
export function safeNext(value: unknown) {
  const fallback = "/account";
  if (typeof value !== "string" || value.length > 1800 || !/^\/(?!\/)/.test(value) || value.includes("\\")) return fallback;
  const origin = "https://wearit.invalid";
  try {
    const url = new URL(value, origin);
    if (
      url.origin !== origin ||
      url.pathname.startsWith("//") ||
      /^\/(login|signup|auth)(?:\/|$)/.test(url.pathname)
    ) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}

export const canonicalOrigin = "https://www.wearbrief.com";
export const migratedHosts = ["wearbrief.com", "wearit-weld.vercel.app"];
const productionHosts = [new URL(canonicalOrigin).hostname, ...migratedHosts];

function resolveApplicationOrigin(
  value: string | undefined,
  deployment: string | undefined,
  vercelProductionHost: string | undefined,
) {
  // Vercel exposes the production hostname on previews as well.
  if (deployment !== "production") return value;
  if (!value) {
    return productionHosts.includes(vercelProductionHost ?? "") ? canonicalOrigin : undefined;
  }
  const configured = URL.parse(value);
  if (
    configured?.protocol === "https:" &&
    configured.href === configured.origin + "/" &&
    productionHosts.includes(configured.host)
  ) return canonicalOrigin;
  return value;
}

export function applicationOrigin() {
  // Server redirects must use the trusted configuration of the running deployment.
  // Direct NEXT_PUBLIC_* references are replaced with build-time values by Next.js.
  return resolveApplicationOrigin(
    Reflect.get(process.env, "NEXT_PUBLIC_APP_URL"),
    process.env.VERCEL_ENV || process.env.WEARIT_DEPLOYMENT_ENV,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  );
}

export function discoverability(
  value: string | undefined,
  deployment: string | undefined,
  mode: string | undefined,
  vercelProductionHost?: string,
) {
  let origin: string | null = null;
  try {
    const url = new URL(resolveApplicationOrigin(value, deployment, vercelProductionHost) ?? "");
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash &&
      url.hostname.includes(".") &&
      !/^(?:[\d.]+)$|(?:^|\.)(?:localhost|local|invalid|example|internal|test)$|(?:^|\.)example\.(?:com|net|org)$/.test(
        url.hostname,
      )
    )
      origin = url.origin;
  } catch {
    /* An unconfigured build previews locally. */
  }
  const indexable =
    !!origin &&
    (deployment ? deployment === "production" : mode === "production");
  return { origin, indexable };
}
export const searchSite = discoverability(
  process.env.NEXT_PUBLIC_APP_URL,
  process.env.VERCEL_ENV || process.env.WEARIT_DEPLOYMENT_ENV,
  process.env.NODE_ENV,
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
);

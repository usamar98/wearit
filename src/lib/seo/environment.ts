export function discoverability(
  value: string | undefined,
  deployment: string | undefined,
  mode: string | undefined,
  vercelProductionHost?: string,
) {
  // Vercel supplies the production hostname on preview deployments too.
  const knownProductionOrigin =
    deployment === "production" &&
    vercelProductionHost === "wearit-weld.vercel.app"
      ? "https://" + vercelProductionHost
      : "";
  let origin: string | null = null;
  try {
    const url = new URL(value || knownProductionOrigin);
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
  process.env.VERCEL_ENV === "production"
    ? process.env.VERCEL_PROJECT_PRODUCTION_URL
    : undefined,
);

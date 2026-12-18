// These services continue to accept requests after the customer-facing product tools close.
// Each retained handler still enforces its own authentication, signatures and HTTP methods.
const servicePaths = new Set([
  "/api/outfits/saved",
  "/api/outfits/testing",
  "/api/outfits/plan",
  "/api/outfits/pass",
  "/api/outfits/preview",
  "/api/outfits/events",
  "/api/health",
  "/api/auth/status",
  "/api/account/profile",
  "/api/account/password",
  "/api/account/delete",
  "/api/billing/checkout",
  "/api/billing/portal",
  "/api/billing/webhook",
  "/api/brands/billing/workspace",
  "/api/brands/billing/checkout",
  "/api/brands/billing/portal",
  "/api/brands/billing/webhook",
  "/api/brands/generate/reconcile",
  "/api/shopping/reconcile",
  "/api/try-on/reconcile",
]);

const fittingCallback = /^\/api\/try-on\/callback\/[\da-fA-F]{8}(?:-[\da-fA-F]{4}){3}-[\da-fA-F]{12}$/;

export function retiredApiResponse(request: Request): Response | null {
  const path = new URL(request.url).pathname.replace(/\/$/, "");
  // Treat encoded API prefixes as API requests too, while admitting only canonical service paths.
  let namespace = path.split("/")[1] ?? "";
  try { namespace = decodeURIComponent(namespace); } catch { /* An invalid segment cannot name a service. */ }
  if (!/^api(?:\/|$)/i.test(namespace)) return null;
  if (servicePaths.has(path) || fittingCallback.test(path)) return null;

  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
  if (request.method === "HEAD") return new Response(null, { status: 410, headers });
  return Response.json({ error: "This WearBrief product tool has been retired." }, { status: 410, headers });
}

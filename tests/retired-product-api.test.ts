import assert from "node:assert/strict";
import test from "node:test";
import { retiredApiResponse } from "../src/lib/platform/service-routes";

const check = (path: string, method = "GET") => retiredApiResponse(new Request("https://wearbrief.com" + path, { method }));

test("product requests stop before provider access, including old public and nested endpoints", async () => {
  for (const path of [
    "/api/adradar/search", "/api/shopping", "/api/shopping/link", "/api/styling", "/api/try-on",
    "/api/try-on/callback/invalid", "/api/brands/generate/models",
    "/api/brands/copy", "/api/brands/demand", "/api/brands/radar", "/api/brands/planner",
    "/api/brands/assets/image.jpg", "/api/brands/assets/invalid", "/api/brands/assets/823cf092-c927-4ff9-ab41-362b764fa68d/extra",
    "/api/brands/campaign-package", "/api/closet", "/api/wardrobe", "/api/shares/example/vote",
    "/api/growth", "/api/watches", "/api/uploads", "/api/account/moderate", "/api/account/report",
    "/API/styling", "/%61pi/styling", "/api%2fshopping", "/api/billing/other", "/api/brands/billing/workspace/extra",
  ]) {
    for (const method of ["GET", "POST", "PATCH", "DELETE", "HEAD"]) {
      const result = check(path, method);
      assert.equal(result?.status, 410, path + " " + method);
      assert.match(result.headers.get("Cache-Control") ?? "", /no-store/);
      if (method === "HEAD") assert.equal(await result.text(), "");
    }
  }
});

test("studio requests reach their workspace checks and retired actions stay closed", () => {
  for (const path of ["workspace", "products/import", "assets", "generate"])
    assert.equal(check("/api/brands/" + path, "POST"), null);
  const asset = "/api/brands/assets/823cf092-c927-4ff9-ab41-362b764fa68d?workspace=draft";
  for (const method of ["GET", "HEAD", "PATCH"]) assert.equal(check(asset, method), null);
  assert.equal(check(asset, "DELETE")?.status, 410);
});

test("identity, payments, signed callbacks and reconciliation reach their existing method/auth checks", () => {
  for (const path of [
    "/api/health", "/api/auth/status", "/api/account/profile", "/api/account/password", "/api/account/delete",
    "/api/billing/checkout", "/api/billing/webhook", "/api/billing/portal", "/api/brands/billing/workspace",
    "/api/brands/billing/checkout", "/api/brands/billing/webhook", "/api/brands/billing/portal",
    "/api/try-on/callback/823cf092-c927-4ff9-ab41-362b764fa68d?provider=fal",
    "/api/brands/generate/reconcile", "/api/shopping/reconcile", "/api/try-on/reconcile",
    "/auth/callback", "/signup", "/account/settings", "/_next/static/chunks/main.js",
  ]) assert.equal(check(path), null, path);
});

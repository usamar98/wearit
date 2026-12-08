import { chromium } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { startMerchantFixture } from "../tests/brand-workspace-fixture.mjs";
import { alice } from "../tests/platform-fixture.mjs";

// Usage: node scripts/audit-merchant-browser.mjs before|after|production|preview [origin]
// Production and preview audits are anonymous GET-only browser sessions.
const mode = process.argv[2];
if (!["before", "after", "production", "preview"].includes(mode))
  throw new Error("Specify before, after, production or preview.");
const local = ["before", "after"].includes(mode);
if (process.argv.length > 4) throw new Error("Expected a mode and an optional origin.");
const origin = new URL(
  process.argv[3] ||
    (local ? "http://127.0.0.1:3183" : "https://www.wearbrief.com"),
).origin;
if (local && !["localhost", "127.0.0.1"].includes(new URL(origin).hostname))
  throw new Error("Local measurements require loopback.");
if (!local && new URL(origin).protocol !== "https:")
  throw new Error("A hosted audit requires HTTPS.");
const dir = join("docs", "audit-evidence", mode);
await mkdir(dir, { recursive: true });
const sizes = [
  [1440, 900],
  [1280, 800],
  [768, 1024],
  [390, 844],
  [360, 800],
];
const routes = [
  "/",
  "/brands",
  "/brands/pricing",
  "/signup?next=/brands/dashboard",
  "/login?next=/brands/dashboard",
  "/account",
  "/discover",
  "/try-on",
  "/builder",
  "/search",
  "/stylist",
  "/saved",
  "/closet",
  "/billing",
  "/account/settings",
  "/usage",
  "/admin",
  "/admin/growth",
  "/brands/dashboard",
  "/brands/intelligence/ads",
  "/brands/intelligence/ads/123456",
  "/brands/intelligence/saved",
  "/brands/intelligence/competitors",
  "/brands/studio/photography",
  "/brands/studio/image-ads",
  "/brands/studio/video-ads",
  "/brands/studio/carousel-ads",
  "/brands/brand-kit",
  "/brands/products",
  "/brands/campaigns",
  "/brands/assets",
  "/brands/billing",
  "/brands/settings",
];
const merchant = routes.filter(
  (p) =>
    p.startsWith("/brands/") &&
    p !== "/brands/pricing",
);
const supplementaryRoutes = [
  "/demo",
  "/try-on/compare",
  "/privacy",
  "/refunds",
  "/terms",
  "/account/report-received",
  "/brands/intelligence",
  "/brands/studio",
];
const summary = {
  mode,
  origin,
  measuredAt: new Date().toISOString(),
  revision: execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim(),
  buildId: local ? (await readFile(".next/BUILD_ID", "utf8")).trim() : null,
  sourceChanges: local
    ? !!execFileSync(
        "git",
        ["status", "--porcelain", "--", "src", "next.config.ts"],
        { encoding: "utf8" },
      ).trim()
    : null,
  screens: [],
  routes: [],
  metrics: [],
  documents: [],
};
if (!local) summary.revision = null;
const browser = await chromium.launch({ channel: "chrome", headless: true });
let fixture;
const sanitize = (value) =>
  String(value || "")
    .replace(/https?:\/\/[^\s)"']+/g, (s) => {
      try {
        return new URL(s).pathname;
      } catch {
        return "[resource]";
      }
    })
    .slice(0, 160);
async function makeContext(viewport) {
  const ctx = await browser.newContext({
    viewport: { width: viewport[0], height: viewport[1] },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  if (!local)
    await ctx.route("**/*", (route) =>
      ["GET", "HEAD", "OPTIONS"].includes(route.request().method())
        ? route.continue()
        : route.abort(),
    );
  await ctx.addInitScript(() => {
    window.auditVitals = { lcp: null, cls: 0 };
    try {
      new PerformanceObserver((entries) => {
        for (const e of entries.getEntries())
          window.auditVitals.lcp = Math.round(e.startTime);
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((entries) => {
        for (const e of entries.getEntries())
          if (!e.hadRecentInput) window.auditVitals.cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    } catch {}
  });
  return ctx;
}
async function measure(
  ctx,
  base,
  path,
  viewport,
  scope,
  { screen = false, benchmark = false } = {},
) {
  const page = await ctx.newPage(),
    errors = [],
    failed = [],
    httpFailures = [];
  page.setDefaultNavigationTimeout(18000);
  page.on("pageerror", (e) => errors.push(sanitize(e.message)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(sanitize(m.text()));
  });
  page.on("requestfailed", (r) => {
    if (r.failure()?.errorText !== "net::ERR_ABORTED")
      failed.push([new URL(r.url()).pathname, r.failure()?.errorText]);
  });
  page.on("response", (r) => {
    if (r.status() >= 400)
      httpFailures.push([new URL(r.url()).pathname, r.status()]);
  });
  const row = { scope, path, viewport: viewport.join("x") };
  try {
    const response = await page.goto(base + path, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForLoadState("load", { timeout: 7000 }).catch(() => {});
    const timings = await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.race([
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
        new Promise((done) => setTimeout(done, 250)),
      ]);
      const nav = performance.getEntriesByType("navigation")[0];
      return {
        ttfbMs: Math.round(nav.responseStart),
        lcpMs: window.auditVitals.lcp,
        cls: +window.auditVitals.cls.toFixed(4),
        transferKiB: Math.round(
          performance
            .getEntriesByType("resource")
            .reduce((n, r) => n + r.transferSize, nav.transferSize) / 1024,
        ),
      };
    });
    if (benchmark)
      summary.metrics.push({ scope, path, viewport: row.viewport, ...timings });
    const inspected = await page.evaluate(() => {
      const meta = (name) =>
        document.querySelector('meta[name="' + name + '"]')?.content || null;
      const displayed = (e) =>
        e.getBoundingClientRect().width > 0 &&
        e.getBoundingClientRect().height > 0 &&
        !e.closest("[hidden],[inert]");
      const unlabeled = [
        ...document.querySelectorAll(
          "input:not([type=hidden]),textarea,select",
        ),
      ].filter(
        (e) =>
          displayed(e) &&
          !e.labels?.length &&
          !e.hasAttribute("aria-label") &&
          !e.hasAttribute("aria-labelledby") &&
          !["submit", "button"].includes(e.type),
      );
      return {
        deployment: document.documentElement.getAttribute("data-dpl-id"),
        title: document.title,
        h1: [...document.querySelectorAll("h1")].map((e) =>
          e.textContent.trim(),
        ),
        overflowPx: Math.max(
          0,
          document.documentElement.scrollWidth - innerWidth,
        ),
        brokenImages: [...document.images]
          .filter((i) => i.complete && i.currentSrc && !i.naturalWidth)
          .map((i) => i.alt),
        emptyButtons: [...document.querySelectorAll("button,a[href]")].filter(
          (e) =>
            displayed(e) &&
            !e.textContent.trim() &&
            !e.getAttribute("aria-label") &&
            !e.getAttribute("aria-labelledby") &&
            !e.getAttribute("title") &&
            !e.querySelector("img[alt]:not([alt=''])"),
        ).length,
        unlabeledFields: unlabeled.length,
        imagesMissingAlt: document.querySelectorAll("img:not([alt])").length,
        mainCount: document.querySelectorAll("main,[role=main]").length,
        canonical: document.querySelector("link[rel=canonical]")?.href || null,
        description: !!meta("description"),
        robots: meta("robots"),
        og: !!document.querySelector('meta[property="og:title"]'),
        structuredData: document.querySelectorAll(
          'script[type="application/ld+json"]',
        ).length,
        notice:
          document.body.innerText.match(
            /.{0,22}(?:awaiting configuration|awaiting setup|not found|authentication required|deployment protection).{0,55}/i,
          )?.[0] || null,
      };
    });
    Object.assign(row, {
      status: response?.status() || 0,
      finalPath: new URL(page.url()).pathname,
      redirected: !!response?.request().redirectedFrom(),
      xRobots: response?.headers()["x-robots-tag"] || null,
      ...inspected,
    });
    if (screen) {
      const file =
        scope +
        "-" +
        (path.split("?")[0].slice(1).replaceAll("/", "-") || "home") +
        "-" +
        row.viewport +
        ".webp";
      await sharp(
        await page.screenshot({ animations: "disabled", timeout: 12000 }),
      )
        .webp({ quality: 72 })
        .toFile(join(dir, file));
      summary.screens.push(file);
    }
  } catch (e) {
    row.error = sanitize(e.message);
  }
  row.errors = [...new Set(errors)];
  row.failed = failed;
  row.httpFailures = httpFailures;
  summary.routes.push(row);
  await page.close();
}
async function publicSweep() {
  for (const size of sizes) {
    const ctx = await makeContext(size);
    const paths =
      size[0] === 1440
        ? [
            ...routes,
            ...supplementaryRoutes,
            ...(local
              ? [
                  "/try-on/audit-invalid-id",
                  "/share/audit-invalid-token",
                  "/vote/audit-invalid-token",
                ]
              : []),
          ]
        : local
          ? [
              "/",
              "/brands",
              "/brands/pricing",
              "/signup?next=/brands/dashboard",
              "/login?next=/brands/dashboard",
            ]
          : ["/", "/brands", "/brands/pricing"];
    // Prioritize imagery so baseline files are available before the full sweep.
    for (const path of paths) {
      await measure(ctx, origin, path, size, "public", {
        screen:
          path === "/brands" ||
          (path === "/" && [1440, 390].includes(size[0])) ||
          (path === "/brands/pricing" && [1440, 390].includes(size[0])),
        benchmark: ["/", "/brands", "/brands/pricing"].includes(
          path,
        ),
      });
    }
    await ctx.close();
  }
}
async function privateSweep() {
  fixture = await startMerchantFixture();
  const created = await fixture.db.query(
    "select public.brand_create_workspace($1,'Sample Atelier') as id",
    [alice],
  );
  const ws = created.rows[0].id;
  const id = randomUUID();
  await fixture.db.query(
    "insert into brand_products(id,workspace_id,name,sku,category,description) values($1,$2,'Cotton shirt','VERIFY-01','Shirts','An audit fixture.')",
    [id, ws],
  );
  for (const size of sizes) {
    const ctx = await makeContext(size);
    const result = await ctx.request.post(fixture.origin + "/auth/login", {
      form: {
        email: fixture.email,
        password: fixture.password,
        next: "/brands/dashboard",
      },
      maxRedirects: 0,
    });
    if (result.status() !== 303)
      throw new Error("Fixture sign-in failed " + result.status());
    const paths = [1440, 390].includes(size[0])
      ? merchant
      : [
          "/brands/dashboard",
          "/brands/campaigns",
          "/brands/products",
          "/brands/studio/photography",
        ];
    for (const path of paths)
      await measure(
        ctx,
        fixture.origin,
        path + "?workspace=" + ws,
        size,
        "merchant",
        {
          screen:
            path === "/brands/dashboard" ||
            (path === "/brands/campaigns" && [1440, 390].includes(size[0])),
        },
      );
    await ctx.close();
  }
  summary.fixtureErrors = fixture.errors.map(sanitize);
}
try {
  let protectedPreview = false;
  if (mode === "preview") {
    const probe = await makeContext(sizes[0]);
    await measure(probe, origin, "/brands", sizes[0], "entry", {
      screen: true,
    });
    const first = summary.routes.at(-1);
    protectedPreview =
      !first ||
      Boolean(first.error) ||
      [401, 403].includes(first.status) ||
      /(?:login|authentication|sign in).*vercel/i.test(first.title || "") ||
      first.h1?.some((h) =>
        /log in to vercel|authentication required/i.test(h),
      );
    summary.protectedPreview = protectedPreview;
    await probe.close();
  }
  if (!protectedPreview) {
    const work = [publicSweep()];
    if (local) work.push(privateSweep());
    await Promise.all(work);
  }
  const ctx = await makeContext(sizes[0]);
  const documents = protectedPreview ? [] : ["/robots.txt", "/sitemap.xml"];
  for (const path of documents) {
    const r = await ctx.request.get(origin + path);
    const body = await r.text();
    summary.documents.push({
      path,
      status: r.status(),
      urls: (body.match(/<loc>/g) || []).length,
      hasPublicBrands: body.includes("/brands</loc>"),
      privateBrandPathsListed:
        /<loc>[^<]*\/brands\/(?:dashboard|billing|assets|campaigns|products|studio\/|intelligence\/)/.test(
          body,
        ),
    });
  }
  await ctx.close();
} finally {
  await fixture?.close();
  await browser.close();
  await writeFile(
    join(dir, "browser.json"),
    JSON.stringify(summary, null, 2) + "\n",
  );
  const navigationErrors = summary.routes.filter((row) => row.error).length;
  if (navigationErrors) process.exitCode = 1;
  console.log(
    JSON.stringify({
      mode,
      routes: summary.routes.length,
      screens: summary.screens.length,
      navigationErrors,
    }),
  );
}

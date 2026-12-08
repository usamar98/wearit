/**
 * Crawl an already-running release from the repository root.
 * node scripts/check-seo.mjs --base http://127.0.0.1:3185 --origin https://www.wearbrief.com
 * node scripts/check-seo.mjs --base http://127.0.0.1:3186 --preview
 * A preview configured with a production origin also takes --origin.
 *
 * For a local server-side provider guard set WEARIT_SEO_GUARD_LOG to a fresh,
 * absolute log path before starting the fixture with:
 * node --import ./scripts/check-seo.mjs node_modules/next/dist/bin/next start -p 3185
 * Pass the same path to this crawl via --guard-log. The guard records hostnames only.
 */
import assert from "node:assert/strict";
import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const paidHost =
  /(^|\.)(dataforseo\.com|scrapecreators\.com|serpapi\.com|fal\.run|api\.fal\.ai|fashn\.ai|generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com)$/i;
const paidApi = /^\/api\/(shopping|try-on|styling|uploads|brands\/(?:demand|generate|planner|radar))(\/|$)/;
const standalone =
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (!standalone && process.env.WEARIT_SEO_GUARD_LOG) {
  const log = process.env.WEARIT_SEO_GUARD_LOG;
  const original = globalThis.fetch;
  globalThis.fetch = (input, options) => {
    const target = new URL(input instanceof Request ? input.url : input);
    if (paidHost.test(target.hostname)) {
      appendFileSync(log, "blocked " + target.hostname + "\n");
      return Promise.reject(
        new Error("SEO crawl blocked a paid provider request"),
      );
    }
    return original(input, options);
  };
  appendFileSync(log, "guard ready " + process.pid + "\n");
}

const redirects = {
  "/compare-clothing-prices": "/clothing-price-comparison",
  "/affordable-designer-alternatives": "/designer-alternatives",
  "/christmas-party-outfits": "/occasions/christmas-party-outfits",
  "/new-years-eve-outfits": "/occasions/new-years-eve-outfits",
  "/winter-wedding-outfits": "/occasions/winter-wedding-guest-outfits",
  "/old-money-outfits": "/styles/old-money",
  "/streetwear-outfits": "/styles/streetwear",
  "/outfits-under-100": "/outfits/under-100",
  "/outfits-under-150": "/outfits/under-150",
};

async function crawl() {
  const { values } = parseArgs({
    options: {
      base: { type: "string" },
      origin: { type: "string" },
      preview: { type: "boolean" },
      "guard-log": { type: "string" },
      channel: { type: "string" },
    },
  });
  assert.ok(
    values.base && (values.origin || values.preview),
    "Supply --base plus --origin or --preview",
  );
  const base = new URL(values.base).origin;
  const origin = values.origin ? new URL(values.origin).origin : null;
  const guardLog = values["guard-log"];
  if (guardLog)
    assert.match(
      readFileSync(guardLog, "utf8"),
      /^guard ready \d+$/m,
      "Server guard not attached",
    );

  const [{ chromium }, { default: sharp }, { tsImport }] = await Promise.all([
    import("@playwright/test"),
    import("sharp"),
    import("tsx/esm/api"),
  ]);
  const { publicPages, catalogue, cardPath } = await tsImport(
    "../src/lib/seo/registry.ts",
    import.meta.url,
  );
  const { brandPublicPages } = await tsImport(
    "../src/lib/brands/marketing.ts", import.meta.url,
  );
  const businessPages = new Map(brandPublicPages.map(page => [page.path, page]));
  const expected = [...publicPages.keys(), ...businessPages.keys()];
  const errors = [],
    browserAttempts = new Set(),
    links = new Map(),
    graph = new Map();
  const titles = new Set(),
    descriptions = new Set(),
    headings = new Set();
  const normalize = (value) => value.replace(/\s+/g, " ").trim();
  const urlFor = (path) => new URL(path, base);
  const request = (path) =>
    fetch(urlFor(path), {
      redirect: "manual",
      signal: AbortSignal.timeout(30_000),
    });
  const check = async (label, verify) => {
    try {
      await verify();
    } catch (error) {
      errors.push(label + " — " + error.message);
    }
  };
  const browser = await chromium.launch({
    channel: values.channel || process.env.WEARIT_BROWSER_CHANNEL || "chrome",
    headless: true,
  });
  let assetsChecked = 0,
    hydrated = 0,
    sitemapUrls = 0;
  try {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    const sitemap = await request("/sitemap.xml");
    assert.equal(sitemap.status, 200, "Sitemap HTTP status");
    const xml = await sitemap.text();
    const sitemapRows = await page.evaluate((xml) => {
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      if (doc.querySelector("parsererror"))
        throw Error("Malformed sitemap XML");
      return Array.from(doc.getElementsByTagName("url"), (row) => ({
        url: row.getElementsByTagName("loc")[0]?.textContent,
        modified: row.getElementsByTagName("lastmod")[0]?.textContent,
        images: Array.from(row.getElementsByTagNameNS("http://www.google.com/schemas/sitemap-image/1.1", "loc"), el => el.textContent),
      }));
    }, xml);
    sitemapUrls = sitemapRows.length;
    await check("sitemap", () => {
      assert.deepEqual(
        sitemapRows.map((row) => row.url).sort(),
        values.preview ? [] : expected.map((p) => origin + p).sort(),
      );
      for (const row of sitemapRows) {
        assert.equal(
          row.modified?.slice(0, 10),
          publicPages.get(new URL(row.url).pathname)?.updated,
        );
        assert.ok(row.images.length && row.images.every(image => new URL(image).origin === origin), "Sitemap image origin: " + row.url);
      }
    });
    await check("robots.txt", async () => {
      const robots = await request("/robots.txt");
      assert.equal(robots.status, 200);
      const text = await robots.text();
      assert.match(text, /^User-Agent:\s*\*\s*$/im);
      if (values.preview) assert.doesNotMatch(text, /^Sitemap:/im);
      else assert.ok(text.includes(origin + "/sitemap.xml"));
    });
    for (const [source, destination] of Object.entries(redirects))
      await check(source, async () => {
        const response = await request(source);
        assert.equal(response.status, 308);
        assert.equal(
          new URL(response.headers.get("location"), base).pathname,
          destination,
        );
      });
    for (const path of [
      "/this-look-does-not-exist",
      "/styles/unreviewed-combination",
      "/guides/unpublished-test-guide",
    ]) {
      await check(path, async () =>
        assert.equal((await request(path)).status, 404),
      );
    }
    for (const path of expected)
      await check(path, async () => {
        const business = businessPages.get(path),
          meta = business ?? publicPages.get(path),
          entry = catalogue.get(path);
        const response = await page.goto(urlFor(path).href, {
          waitUntil: "domcontentloaded",
        });
        assert.equal(response?.status(), 200, "HTTP status");
        assert.equal(new URL(page.url()).pathname, path, "Unexpected redirect");
        const dom = await page.evaluate(() => {
          const text = (s) =>
            Array.from(document.querySelectorAll(s), (e) =>
              e.textContent.trim(),
            );
          const attrs = (s, a) =>
            Array.from(document.querySelectorAll(s), (e) => e.getAttribute(a));
          return {
            titles: text("title"),
            h1: text("main h1"),
            descriptions: attrs('meta[name="description"]', "content"),
            canonical: attrs('link[rel="canonical"]', "href"),
            robots: attrs('meta[name="robots"]', "content").join(","),
            og: attrs('meta[property="og:image"]', "content"),
            ogUrl: attrs('meta[property="og:url"]', "content"),
            siteName: attrs('meta[property="og:site_name"]', "content"),
            ogTitle: attrs('meta[property="og:title"]', "content"),
            ogDescription: attrs('meta[property="og:description"]', "content"),
            twitterTitle: attrs('meta[name="twitter:title"]', "content"),
            twitterDescription: attrs('meta[name="twitter:description"]', "content"),
            twitterImage: attrs('meta[name="twitter:image"]', "content"),
            twitter: attrs('meta[name="twitter:card"]', "content"),
            structured: text('script[type="application/ld+json"]').flatMap(
              (v) => {
                const ld = JSON.parse(v);
                if (ld["@context"] !== "https://schema.org")
                  throw Error("Unknown JSON-LD context");
                return ld["@graph"] ?? [ld];
              },
            ),
            crumbs: attrs('nav[aria-label="Breadcrumb"] a', "href"),
            current: text('nav[aria-label="Breadcrumb"] [aria-current="page"]'),
            anchors: attrs("a[href]", "href"),
            ids: attrs("[id]", "id"),
            body: document.querySelector("main")?.textContent ?? "",
            overflow: document.documentElement.scrollWidth - innerWidth,
            missingAlt: document.querySelectorAll("main img:not([alt])").length,
          };
        });
        assert.equal(dom.titles.length, 1);
        assert.ok(dom.titles[0].startsWith(meta.title), "Missing page title");
        assert.equal(dom.titles[0].match(/\bWearBrief\b/g)?.length, 1, "Expected the brand once per title");
        if (business) assert.ok(dom.titles[0].endsWith(" | WearBrief for Brands"));
        assert.deepEqual(dom.descriptions, [meta.description]);
        assert.deepEqual(dom.siteName, ["WearBrief"]);
        assert.deepEqual(dom.ogTitle, dom.titles);
        assert.deepEqual(dom.twitterTitle, dom.titles);
        assert.deepEqual(dom.ogDescription, dom.descriptions);
        assert.deepEqual(dom.twitterDescription, dom.descriptions);
        assert.doesNotMatch(
          [dom.titles[0], dom.descriptions[0], JSON.stringify(dom.structured)].join("\n"),
          /\b(?:WearIt|WEARIT)\b/,
          "Retired brand in search or structured data",
        );
        assert.ok(
          dom.h1.length === 1 && dom.h1[0].length > 0,
          "Expected one main H1",
        );
        for (const [set, value] of [
          [titles, dom.titles[0]],
          [descriptions, dom.descriptions[0]],
          [headings, dom.h1[0]],
        ]) {
          assert.ok(
            !set.has(normalize(value)),
            "Duplicate title, description or H1: " + value,
          );
          set.add(normalize(value));
        }
        assert.deepEqual(
          dom.canonical.map((href) => new URL(href).href),
          origin ? [origin + path] : [],
        );
        const directives =
          dom.robots + "," + (response.headers()["x-robots-tag"] || "");
        if (values.preview) assert.match(directives, /\bnoindex\b/i);
        else {
          assert.match(dom.robots, /\bindex\b/i);
          assert.doesNotMatch(directives, /\bnoindex\b/i);
        }
        assert.ok(
          dom.overflow <= 1,
          "Mobile overflow of " + dom.overflow + "px",
        );
        assert.equal(dom.missingAlt, 0, "Missing main image alt attribute");
        if (entry) {
          assert.equal(dom.h1[0], entry.h1);
          assert.ok(
            dom.body.includes(entry.intro) &&
              entry.sections.every((s) => dom.body.includes(s.text)),
            "Main copy needs JavaScript",
          );
          assert.ok(
            entry.faqs.every(
              (f) => dom.body.includes(f.q) && dom.body.includes(f.a),
            ),
            "Missing SSR FAQ",
          );
        }
        const neighbors = new Set();
        for (const raw of dom.anchors) {
          const target = new URL(raw, urlFor(path));
          if (target.origin !== base && target.origin !== origin) continue;
          if (target.hash && target.pathname === path && !target.search)
            assert.ok(
              dom.ids.includes(decodeURIComponent(target.hash.slice(1))),
              "Missing fragment " + raw,
            );
          assert.ok(
            !Object.hasOwn(redirects, target.pathname),
            "Obsolete link " + raw,
          );
          const key = target.pathname + target.search;
          links.set(key, path);
          if (publicPages.has(key) || businessPages.has(key)) neighbors.add(key);
        }
        graph.set(path, neighbors);
        if (!business && path !== "/") {
          assert.ok(
            dom.crumbs.includes("/") && dom.current.length === 1,
            "Missing visible breadcrumb",
          );
        }
        if (origin) {
          assert.deepEqual(dom.ogUrl.map(href => new URL(href).href), [origin + path]);
          assert.deepEqual(dom.og, [origin + (business ? business.image : cardPath(path, "social"))]);
          assert.deepEqual(dom.twitterImage, dom.og);
          assert.deepEqual(dom.twitter, ["summary_large_image"]);
          const types = new Map(
            dom.structured.map((node) => [node["@type"], node]),
          );
          if (path === "/" || path === "/about") {
            assert.equal(types.get("WebSite")?.name, "WearBrief");
            assert.equal(types.get("Organization")?.name, "WearBrief");
          }
          if (path === "/")
            assert.ok(
              types.has("WebApplication") || types.has("SoftwareApplication"),
              "Missing app schema",
            );
          if (!business && path !== "/") {
            const crumbs = types.get("BreadcrumbList")?.itemListElement;
            assert.ok(
              crumbs?.length > 1 &&
                crumbs.every(
                  (c, i) =>
                    c.position === i + 1 && c.name && c["@type"] === "ListItem",
                ),
            );
            assert.deepEqual(
              crumbs.map((c) => c.item),
              [...dom.crumbs, path].map((p) => origin + p),
              "Schema and visible breadcrumb paths differ",
            );
          }
          if (entry?.kind === "article") {
            const article = types.get("Article");
            assert.equal(article?.headline, entry.h1);
            assert.equal(article.mainEntityOfPage, origin + path);
            assert.equal(article.dateModified.slice(0, 10), meta.updated);
            assert.ok(
              article.author?.name && dom.body.includes(article.author.name),
            );
          }
          assert.ok(
            !types.has("Offer") && !types.has("Product"),
            "Unexpected retailer merchant schema",
          );
        }
      });

    await check("home navigation reachability", () => {
      const visited = new Set(["/"]);
      let frontier = ["/"];
      for (let depth = 0; depth < 3; depth++) {
        frontier = frontier
          .flatMap((path) => [...(graph.get(path) || [])])
          .filter((path) => !visited.has(path));
        frontier.forEach((path) => visited.add(path));
      }
      assert.deepEqual(
        expected.filter((path) => !visited.has(path)),
        [],
      );
    });
    for (const [key, from] of links) {
      const linkedPage = new URL(key, base).pathname;
      if (publicPages.has(linkedPage) || businessPages.has(linkedPage) || key.startsWith("/editorial-cards/")) continue;
      await check(from + " → " + key, async () => {
        assert.ok(
          !paidApi.test(new URL(key, base).pathname),
          "Anchor links directly to a paid tool API",
        );
        let result = await request(key),
          hops = 0;
        while (
          [301, 302, 303, 307, 308].includes(result.status) &&
          hops++ < 5
        ) {
          const dest = new URL(result.headers.get("location"), result.url);
          assert.ok(
            dest.origin === base || dest.origin === origin,
            "Unexpected off-site redirect",
          );
          result = await request(dest.pathname + dest.search);
        }
        assert.equal(result.status, 200, "Broken link");
        if ((result.headers.get("content-type") || "").includes("text/html"))
          assert.match(
            result.headers.get("x-robots-tag") || "",
            /noindex/i,
            "Noncanonical workflow should be noindex",
          );
      });
    }
    for (const path of publicPages.keys())
      for (const format of ["social", "pin"]) {
        await check(cardPath(path, format), async () => {
          const card = await request(cardPath(path, format));
          assert.equal(card.status, 200);
          assert.match(card.headers.get("content-type") ?? "", /image\/jpeg/);
          const metadata = await sharp(
            Buffer.from(await card.arrayBuffer()),
          ).metadata();
          assert.deepEqual(
            [metadata.format, metadata.width, metadata.height],
            format === "social" ? ["jpeg", 1200, 630] : ["jpeg", 1000, 1500],
          );
          assetsChecked++;
        });
      }
    await context.close();
    const dynamic = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
    });
    await dynamic.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (
        paidHost.test(url.hostname) ||
        (url.origin === base &&
          paidApi.test(url.pathname) &&
          req.method() !== "GET")
      ) {
        browserAttempts.add(req.method() + " " + url.hostname + url.pathname);
        return route.abort();
      }
      return route.continue();
    });
    const active = await dynamic.newPage();
    for (const path of expected)
      await check("hydrated " + path, async () => {
        const result = await active.goto(urlFor(path).href, {
          waitUntil: "networkidle",
        });
        assert.equal(result?.status(), 200);
        hydrated++;
      });
    await dynamic.close();
  } finally {
    await browser.close();
  }
  if (browserAttempts.size)
    errors.push(
      "Unsolicited provider/API requests: " + [...browserAttempts].join(", "),
    );
  if (guardLog)
    await check("server-side provider guard", () =>
      assert.doesNotMatch(readFileSync(guardLog, "utf8"), /^blocked /m),
    );
  console.log(
    JSON.stringify(
      {
        mode: values.preview ? "preview" : "production",
        approvedPages: expected.length,
        sitemapUrls,
        distinctLinkDestinations: links.size,
        renderedWithJavaScript: hydrated,
        jpegAssetsVerified: assetsChecked,
        browserProviderAttempts: browserAttempts.size,
        serverProviderGuard: guardLog ? "enabled" : "unmeasured",
        errors,
      },
      null,
      2,
    ),
  );
  if (errors.length) process.exitCode = 1;
}

if (standalone)
  crawl().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });

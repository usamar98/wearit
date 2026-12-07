import { chromium } from "@playwright/test";
import { require as loadTypeScript } from "tsx/cjs/api";
import { mkdir, writeFile } from "node:fs/promises";
const { publicPages } = loadTypeScript(
  "../src/lib/seo/registry.ts",
  import.meta.url,
);
const { brandPublicPaths } = loadTypeScript(
  "../src/lib/brands/marketing.ts",
  import.meta.url,
);
const mode = process.argv[2];
if (!["before", "after", "production", "preview"].includes(mode))
  throw new Error("Specify before, after, production or preview.");
const base = new URL(process.argv[3]).origin;
const expected = [
  ...new Set([...publicPages.keys(), ...brandPublicPaths]),
].sort();
const browser = await chromium.launch({ channel: "chrome" });
const context = await browser.newContext();
const page = await context.newPage();
try {
  const rows = [];
  const checked = new Set(expected);
  for (const path of expected) {
    const res = await context.request.get(base + path, { timeout: 13000 });
    const html = await res.text();
    const tags = await page.evaluate(
      ({ html, base, path }) => {
        const doc = new DOMParser().parseFromString(html, "text/html");
        const attr = (s, a) => doc.querySelector(s)?.getAttribute(a) ?? null;
        const links = [...doc.querySelectorAll("a[href]")]
          .map((a) => a.getAttribute("href"))
          .filter((h) => h?.startsWith("/") && !h.startsWith("//"))
          .map((h) => new URL(h, base).pathname);
        return {
          path,
          title: doc.querySelector("title")?.textContent || null,
          description: attr("meta[name=description]", "content"),
          canonical: attr("link[rel=canonical]", "href"),
          robots: attr("meta[name=robots]", "content"),
          og: !!attr('meta[property="og:title"]', "content"),
          image: !!attr('meta[property="og:image"]', "content"),
          jsonLd: doc.querySelectorAll('script[type="application/ld+json"]')
            .length,
          h1: doc.querySelectorAll("h1").length,
          links: [...new Set(links)],
        };
      },
      { html, base, path },
    );
    for (const target of tags.links) checked.add(target);
    rows.push({
      ...tags,
      status: res.status(),
      xRobots: res.headers()["x-robots-tag"] || null,
    });
  }
  const linkChecks = [];
  for (const path of checked) {
    if (expected.includes(path) || path.startsWith("/api/")) continue;
    try {
      const r = await context.request.get(base + path, { timeout: 10000 });
      linkChecks.push({ path, status: r.status() });
    } catch (e) {
      linkChecks.push({ path, error: e.name });
    }
  }
  // Keep each route's metadata and the exact internal link targets assessed.
  const dir = "docs/audit-evidence/" + mode;
  await mkdir(dir, { recursive: true });
  await writeFile(
    dir + "/public-inventory.json",
    JSON.stringify(
      {
        base,
        measuredAt: new Date().toISOString(),
        registered: expected.length,
        rows,
        linkChecks,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    JSON.stringify({
      mode,
      registered: expected.length,
      unavailable: rows.filter((r) => r.status >= 400).length,
      brokenLinkTargets: linkChecks.filter((r) => r.error || r.status >= 400),
    }),
  );
} finally {
  await browser.close();
}

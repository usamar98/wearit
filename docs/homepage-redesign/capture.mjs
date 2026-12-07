import { chromium } from "@playwright/test";
import sharp from "sharp";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

async function checkHomepageControls(page, profile) {
  const result = {};
  const samples = page
    .getByRole("group", { name: "Campaign sample gallery" })
    .getByRole("link");
  const enabledSamples = await samples.count();
  const openedSamples = [];
  for (let i = 0; i < enabledSamples; i++) {
    const link = samples.nth(i);
    await link.scrollIntoViewIfNeeded();
    const thumbnailLoaded = await link.locator("img").evaluate(async (img) => {
      await img.decode();
      return img.naturalWidth > 0;
    });
    await link.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.waitFor({ state: "visible" });
    const name = await dialog.getByRole("heading").innerText();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    openedSamples.push({
      name,
      thumbnailLoaded,
      focusRestored: await link.evaluate((el) => el === document.activeElement),
    });
  }
  result.sampleDialogs = openedSamples;
  const panels = [];
  await page.getByRole("radio", { name: "Knitwear", exact: true }).focus();
  for (const label of ["Outerwear", "Eveningwear", "Knitwear"]) {
    const input = page.getByRole("radio", { name: label, exact: true });
    await page.keyboard.press("ArrowRight");
    const id = await input.getAttribute("aria-controls");
    const panel = page.locator("#" + id);
    const imageSizes = await panel.locator("img").evaluateAll(async (imgs) =>
      Promise.all(
        imgs.map(async (img) => {
          await img.decode();
          return [img.naturalWidth, img.naturalHeight];
        }),
      ),
    );
    panels.push({
      label,
      checked: await input.isChecked(),
      imagePanelVisible: await panel.isVisible(),
      imageSizes,
    });
  }
  result.comparisons = panels;
  const clip = page.locator("#studio video");
  await clip.scrollIntoViewIfNeeded();
  result.motion = await clip.evaluate(async (video) => {
    const preloaded = video.preload;
    await video.play();
    await new Promise((resolve) => setTimeout(resolve, 250));
    video.pause();
    return {
      preload: preloaded,
      controls: video.controls,
      duration: video.duration,
      played: video.currentTime > 0,
    };
  });
  if (profile === "mobile") {
    const menu = page.getByLabel("Open menu", { exact: true });
    await menu.click();
    const nav = page.getByRole("navigation", { name: "More navigation" });
    result.mobileMenuOpens = await nav.isVisible();
    await nav.getByRole("link", { name: "The studio" }).click();
    await page
      .waitForURL((u) => u.hash === "#studio", { timeout: 4000 })
      .catch(() => {});
    await page
      .waitForFunction(
        () =>
          Math.abs(
            document.getElementById("studio").getBoundingClientRect().top,
          ) < 130,
        null,
        { timeout: 4000 },
      )
      .catch(() => {});
    result.mobileMenuNavigates = new URL(page.url()).hash === "#studio";
    result.mobileStudioPosition = await page
      .locator("#studio")
      .evaluate((el) => Math.round(el.getBoundingClientRect().top));
    result.mobileMenuCloses = !(await nav.isVisible());
  }
  const internal = await page.locator("a[href]").evaluateAll((links) => [
    ...new Set(
      links
        .map((a) => new URL(a.href))
        .filter(
          (u) =>
            u.origin === location.origin &&
            u.pathname !== "/" &&
            !u.pathname.startsWith("/api/") &&
            !u.pathname.startsWith("/auth/"),
        )
        .map((u) => u.pathname + u.search),
    ),
  ]);
  result.internalLinkChecks = [];
  for (const destination of internal) {
    const response = await page.request.get(
      new URL(destination, page.url()).href,
      { maxRedirects: 5, timeout: 20000 },
    );
    result.internalLinkChecks.push({ destination, status: response.status() });
    await response.dispose();
  }
  return result;
}

const [stage, address] = process.argv.slice(2);
if (!["before", "after"].includes(stage))
  throw new Error("Expected before or after.");
const url = new URL(address);
if (
  url.pathname !== "/" ||
  !["wearit-weld.vercel.app", "localhost", "127.0.0.1"].includes(url.hostname)
) {
  throw new Error(
    "Only the public WearIt homepage or its local checkout is supported.",
  );
}
const output = (name) => fileURLToPath(new URL("./" + name, import.meta.url));
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const checks = await Promise.all(
    [
      [1440, 900],
      [390, 844],
    ].map(async ([width, height]) => {
      const profile = width === 390 ? "mobile" : "desktop";
      const ctx = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: 1,
        isMobile: width === 390,
        hasTouch: width === 390,
        reducedMotion: "reduce",
      });
      const page = await ctx.newPage();
      const errors = [],
        failures = [],
        mutations = [],
        serverErrors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("requestfailed", (req) => {
        if (req.failure()?.errorText !== "net::ERR_ABORTED")
          failures.push([
            new URL(req.url()).pathname,
            req.failure()?.errorText,
          ]);
      });
      page.on("request", (req) => {
        if (req.method() !== "GET" && req.method() !== "HEAD")
          mutations.push([req.method(), new URL(req.url()).pathname]);
      });
      page.on("response", (res) => {
        if (res.status() >= 400)
          serverErrors.push([res.status(), new URL(res.url()).pathname]);
      });
      const response = await page.goto(url.href, {
        waitUntil: "networkidle",
        timeout: 60000,
      });
      await page.evaluate(async () => {
        await document.fonts.ready;
        const bottom = document.documentElement.scrollHeight;
        for (let y = 0; y <= bottom; y += innerHeight * 0.8) {
          window.scrollTo({ top: y, behavior: "instant" });
          await new Promise((resolve) => setTimeout(resolve, 45));
        }
        await Promise.all(
          [...document.images]
            .filter((i) => i.currentSrc && i.checkVisibility())
            .map((i) => i.decode().catch(() => {})),
        );
        window.scrollTo({ top: 0, behavior: "instant" });
      });
      const data = await page.evaluate(() => {
        const visible = (el) =>
          el.checkVisibility() &&
          !!el.getClientRects().length &&
          getComputedStyle(el).visibility !== "hidden" &&
          !el.closest("[inert]");
        const label = (el) =>
          (
            el.getAttribute("aria-label") ||
            el.innerText ||
            el.getAttribute("alt") ||
            ""
          )
            .trim()
            .replace(/\s+/g, " ");
        const rect = (el) => {
          const r = el.getBoundingClientRect();
          return [r.x, r.y, r.width, r.height].map(Math.round);
        };
        const controls = [
          ...document.querySelectorAll(
            "a,button,summary,input,select,textarea",
          ),
        ].filter(visible);
        const headings = [...document.querySelectorAll("h1,h2")].filter(
          visible,
        );
        const links = [...document.querySelectorAll("a[href]")].filter(visible);
        const badTargets = links
          .filter(
            (a) =>
              a.hash &&
              a.pathname === location.pathname &&
              !document.getElementById(decodeURIComponent(a.hash.slice(1))),
          )
          .map((a) => a.hash);
        return {
          title: document.title,
          deployment: document.documentElement.dataset.dplId || null,
          metaDescription: document.querySelector('meta[name="description"]')
            ?.content,
          canonical: document.querySelector('link[rel="canonical"]')?.href,
          socialTitle: document.querySelector('meta[property="og:title"]')
            ?.content,
          schemaBlocks: document.querySelectorAll(
            'script[type="application/ld+json"]',
          ).length,
          documentHeight: document.documentElement.scrollHeight,
          overflowPx: Math.max(
            0,
            document.documentElement.scrollWidth - innerWidth,
          ),
          headings: headings.map((h) => ({
            tag: h.tagName,
            text: label(h),
            top: rect(h)[1],
          })),
          firstScreenControls: controls
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.top >= 0 && r.top < innerHeight;
            })
            .map((el) => ({
              name: label(el),
              box: rect(el),
              ...(el.href ? { href: el.getAttribute("href") } : {}),
            })),
          images: [...document.images].filter(visible).map((i) => ({
            alt: i.alt,
            loaded: i.complete && i.naturalWidth > 0,
          })),
          brokenAnchors: [...new Set(badTargets)],
          linkTargets: [...new Set(links.map((a) => a.getAttribute("href")))],
          unnamedControls: controls
            .filter(
              (el) =>
                !label(el) &&
                !el.labels?.length &&
                !el.querySelector("img[alt]:not([alt=''])") &&
                !el.getAttribute("aria-labelledby"),
            )
            .map((el) => el.outerHTML.slice(0, 110)),
          mainCount: document.querySelectorAll("main").length,
          documentLanguage: document.documentElement.lang,
        };
      });
      for (const [suffix, fullPage] of [
        ["full", true],
        ["viewport", false],
      ]) {
        const buffer = await page.screenshot({
          fullPage,
          animations: "disabled",
          timeout: 60000,
        });
        await sharp(buffer)
          .webp({ quality: 78 })
          .toFile(output(stage + "-" + profile + "-" + suffix + ".webp"));
      }
      await page.addScriptTag({ path: require.resolve("axe-core") });
      const accessibility = await page.evaluate(async () => {
        const r = await window.axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
          },
        });
        return {
          tool: "axe-core " + r.testEngine.version,
          passes: r.passes.length,
          violations: r.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            nodes: v.nodes.map((n) => n.target),
          })),
          manualReview: r.incomplete.map((v) => v.id),
        };
      });
      const interactions =
        stage === "after"
          ? await checkHomepageControls(page, profile)
          : undefined;
      await ctx.close();
      return {
        profile,
        width,
        height,
        status: response?.status(),
        ...data,
        accessibility,
        interactions,
        errors,
        failures,
        serverErrors,
        mutations,
      };
    }),
  );
  const responsive = [];
  if (stage === "after") {
    const context = await browser.newContext({
      reducedMotion: "no-preference",
    });
    const page = await context.newPage();
    for (const [width, height] of [
      [320, 700],
      [360, 800],
      [768, 1024],
      [1024, 768],
      [1280, 800],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(url.href, { waitUntil: "networkidle" });
      responsive.push(
        await page.evaluate(() => {
          const cta = [...document.querySelectorAll("a")].find(
            (a) =>
              /^Create Your Campaign$/i.test(a.textContent.trim()) &&
              a.checkVisibility(),
          );
          const bounds = cta?.getBoundingClientRect();
          return {
            width: innerWidth,
            height: innerHeight,
            overflowPx: Math.max(
              0,
              document.documentElement.scrollWidth - innerWidth,
            ),
            heroCtaVisible:
              !!bounds && bounds.top >= 0 && bounds.bottom <= innerHeight,
            heroCtaDimensions: bounds
              ? [Math.round(bounds.width), Math.round(bounds.height)]
              : null,
          };
        }),
      );
    }
    await context.close();
  }
  await writeFile(
    output(stage + ".json"),
    JSON.stringify(
      { url: url.href, date: new Date().toISOString(), checks, responsive },
      null,
      2,
    ) + "\n",
  );
  for (const check of checks)
    console.log(
      check.profile,
      check.status,
      check.documentHeight,
      check.overflowPx,
      check.headings.slice(0, 4),
      check.firstScreenControls.map((c) => c.name).slice(0, 18),
    );
} finally {
  await browser.close();
}

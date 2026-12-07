import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
// Read-only public entry audit. No signup form is submitted.
const targets = [
  ["FASHN", "https://fashn.ai/"],
  ["Botika", "https://botika.com/"],
  ["AdCreative.ai", "https://www.adcreative.ai/"],
  ["Foreplay", "https://www.foreplay.co/"],
  ["WinningHunter", "https://www.winninghunter.com/"],
  ["Accio", "https://www.accio.com/"],
];
const browser = await chromium.launch({ channel: "chrome", headless: true });
const result = [];
try {
  for (const [name, url] of targets) {
    const measurements = await Promise.all(
      [
        [1440, 900],
        [390, 844],
      ].map(async ([width, height]) => {
        const context = await browser.newContext({
          viewport: { width, height },
          reducedMotion: "reduce",
          serviceWorkers: "block",
        });
        await context.route("**/*", (route) =>
          ["GET", "HEAD", "OPTIONS"].includes(route.request().method())
            ? route.continue()
            : route.abort(),
        );
        const page = await context.newPage();
        const row = { name, url, width, height };
        try {
          const response = await page.goto(url, {
            waitUntil: "domcontentloaded",
            timeout: 22000,
          });
          await page
            .waitForLoadState("load", { timeout: 4000 })
            .catch(() => {});
          await page.waitForTimeout(500);
          row.status = response?.status();
          row.resolved =
            new URL(page.url()).origin + new URL(page.url()).pathname;
          Object.assign(
            row,
            await page.evaluate(() => {
              const visible = (el) =>
                el.getClientRects().length > 0 &&
                getComputedStyle(el).visibility !== "hidden";
              const aboveFold = (el) =>
                visible(el) &&
                el.getBoundingClientRect().top < innerHeight &&
                el.getBoundingClientRect().bottom > 0;
              const links = [...document.querySelectorAll("a[href]")]
                .filter(visible)
                .map((e) => ({
                  label: (
                    e.textContent.trim() ||
                    e.getAttribute("aria-label") ||
                    ""
                  )
                    .replace(/\s+/g, " ")
                    .slice(0, 50),
                  url: e.href,
                  aboveFold: aboveFold(e),
                }));
              const unique = links.filter(
                (l, i) =>
                  l.label &&
                  l.url.startsWith("https:") &&
                  links.findIndex(
                    (o) => o.label === l.label && o.url === l.url,
                  ) === i,
              );
              const match = (pattern) =>
                unique
                  .filter((l) => pattern.test(l.label))
                  .slice(0, 4)
                  .map((l) => ({ ...l, url: l.url.split("?")[0] }));
              return {
                title: document.title.slice(0, 100),
                h1:
                  document
                    .querySelector("h1")
                    ?.textContent.trim()
                    .replace(/\s+/g, " ")
                    .slice(0, 110) || null,
                overflowPx: Math.max(
                  0,
                  document.documentElement.scrollWidth - innerWidth,
                ),
                navLinksAboveFold: document.querySelectorAll("nav a").length
                  ? [...document.querySelectorAll("nav a")].filter(aboveFold)
                      .length
                  : null,
                visibleMenu: [
                  ...document.querySelectorAll("button,[role=button]"),
                ].some(
                  (e) =>
                    aboveFold(e) &&
                    /menu|navigation/i.test(
                      [
                        e.getAttribute("aria-label"),
                        e.getAttribute("class"),
                        e.getAttribute("title"),
                      ].join(" "),
                    ),
                ),
                signup: match(
                  /sign.?up|register|start.*trial|start.*free|get started|try.*free|try.*now|open app|launch app|creat[e ].*account/i,
                ),
                price: match(/pricing|plans/i),
                demo: match(/demo|example|gallery|tour/i),
                blocked:
                  /just a moment|access denied|verify you are human|checking your browser|403 forbidden/i.test(
                    document.title +
                      " " +
                      document.body.innerText.slice(0, 230),
                  ),
              };
            }),
          );
          if (width === 1440 && row.signup?.[0] && !row.blocked) {
            const entry = await context.newPage();
            try {
              const entryResponse = await entry.goto(row.signup[0].url, {
                waitUntil: "domcontentloaded",
                timeout: 15000,
              });
              await entry.waitForTimeout(800);
              row.signupEntry = await entry.evaluate(() => ({
                destination: location.origin + location.pathname,
                title: document.title.slice(0, 90),
                visibleEmail: [
                  ...document.querySelectorAll('input[type="email"]'),
                ].some((e) => e.getClientRects().length > 0),
                visiblePassword: [
                  ...document.querySelectorAll('input[type="password"]'),
                ].some((e) => e.getClientRects().length > 0),
                socialSignIn:
                  /continue with google|sign in with google|sign up with google/i.test(
                    document.body.innerText,
                  ),
                visibleCard: [
                  ...document.querySelectorAll('[autocomplete^="cc-"]'),
                ].some((e) => e.getClientRects().length > 0),
                blocked:
                  /just a moment|verify you are human|access denied/i.test(
                    document.title +
                      " " +
                      document.body.innerText.slice(0, 120),
                  ),
              }));
              row.signupEntry.status = entryResponse?.status();
            } catch (e) {
              row.signupEntry = { error: e.name };
            } finally {
              await entry.close();
            }
          }
        } catch (e) {
          row.error = e.name;
        }
        await context.close();
        return row;
      }),
    );
    result.push(...measurements);
  }
} finally {
  await browser.close();
  await mkdir("docs/audit-evidence", { recursive: true });
  await writeFile(
    "docs/audit-evidence/competitor-entry.json",
    JSON.stringify(
      { observedAt: new Date().toISOString(), observations: result },
      null,
      2,
    ) + "\n",
  );
  console.log(
    result
      .map((r) =>
        [
          r.name,
          r.width,
          r.status || r.error,
          r.blocked || false,
          r.overflowPx,
        ].join(" "),
      )
      .join("\n"),
  );
}

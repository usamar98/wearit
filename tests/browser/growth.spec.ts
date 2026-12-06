import { randomUUID } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

const enabled =
  (process.env.WEARIT_TEST_GROWTH_ENABLED ??
    process.env.NEXT_PUBLIC_GROWTH_ANALYTICS_ENABLED) === "true";
const marker = "private-wardrobe-reference-0612";
type Event = {
  name: string;
  channel: string;
  key: string;
  page: string | null;
};
const control = (page: Page) =>
  page
    .getByRole("contentinfo")
    .getByRole("button", { name: "Privacy choices" });
const setting = (page: Page) => page.locator(".measure-control");
const keyPattern = /^[0-9a-f]{64}$/;
function activeOnly() {
  test.skip(
    !enabled,
    "The fixture was built with optional growth measurement disabled.",
  );
}
async function measurementCookies(context: BrowserContext) {
  return (await context.cookies()).filter((c) =>
    /^wearit_(?:measure|visitor|session|referral)$/.test(c.name),
  );
}
async function recordApprovedRequests(
  page: Page,
  baseURL: string,
  beforeAccept?: (event: Event) => Promise<void> | void,
) {
  const events: Event[] = [];
  const referrers: (string | undefined)[] = [];
  const deletions: { referer?: string }[] = [];
  await page.route(new URL("/api/growth", baseURL).href, async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const event = request.postDataJSON() as Event;
      events.push(event);
      referrers.push(request.headers().referer);
      await beforeAccept?.(event);
      return route.fulfill({ status: 204 });
    }
    if (request.method() === "DELETE") {
      deletions.push({ referer: request.headers().referer });
      return route.fulfill({ status: 204 });
    }
    return route.continue();
  });
  return { events, referrers, deletions };
}
async function consent(page: Page) {
  await control(page).click();
  await setting(page)
    .getByRole("button", { name: "Allow measurement" })
    .click();
}
const trustedCookies = (url: string) => [
  { name: "wearit_measure", value: "yes", url },
  { name: "wearit_visitor", value: randomUUID(), url },
  { name: "wearit_session", value: randomUUID(), url },
];

test("first visit and guest tool use honor the fixture's default privacy settings", async ({
  page,
  context,
}) => {
  const hits: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (
      url.pathname === "/api/growth" ||
      /(^|\.)(?:google-analytics|googletagmanager)\.com$/.test(url.hostname)
    )
      hits.push(r.url());
  });
  await page.goto("/outfit-budget-calculator?utm_source=summer-edit");
  const footer = control(page);
  if (enabled) await expect(footer).toBeVisible();
  else await expect(footer).toHaveCount(0);
  await page.getByRole("button", { name: "Calculate my budget" }).click();
  await expect(
    page.getByRole("heading", { name: "Your category caps" }),
  ).toBeVisible();
  expect(await measurementCookies(context)).toEqual([]);
  expect(hits).toEqual([]);
});

test("consented events contain public labels, survive client navigation and reuse each session’s landing key", async ({
  page,
  baseURL,
  context,
}) => {
  activeOnly();
  const { events, referrers } = await recordApprovedRequests(page, baseURL!);
  const landing = "/clothing-price-comparison";
  await page.goto(landing + "?q=" + marker, {
    referer: "https://www.google.com/search?q=" + marker,
  });
  await consent(page);
  await expect(setting(page).getByRole("status")).toContainText("is on");
  await expect
    .poll(() =>
      events.some(
        (e) =>
          e.name === "landing_visit" &&
          e.page === landing &&
          e.channel === "organic",
      ),
    )
    .toBe(true);
  const first = events.find(
    (e) => e.name === "landing_visit" && e.page === landing,
  )!;
  const initialClock = await page.evaluate(() => performance.timeOrigin);
  const tool = page.locator(".acquisition-widget");
  await tool.getByLabel("Retailer").first().fill(marker);
  for (const field of await tool.getByLabel("Item price").all())
    await field.fill("17.39");
  await tool.getByRole("button", { name: "Compare delivered prices" }).click();
  await expect
    .poll(() =>
      events.some((e) => e.name === "tool_result" && e.page === landing),
    )
    .toBe(true);
  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "Shopping tools", exact: true })
    .click();
  await expect(page).toHaveURL(/\/tools$/);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(initialClock);
  await expect
    .poll(() =>
      events.some((e) => e.name === "landing_visit" && e.page === "/tools"),
    )
    .toBe(true);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const oldSession = (await measurementCookies(context)).find(
    (c) => c.name === "wearit_session",
  )!.value;
  await page.reload();
  await expect(control(page)).toBeVisible();
  await control(page).click();
  await expect(setting(page).getByRole("status")).toContainText("is on");
  expect(
    new Set(
      events
        .filter((e) => e.name === "landing_visit" && e.page === landing)
        .map((e) => e.key),
    ),
  ).toEqual(new Set([first.key]));
  expect(
    (await measurementCookies(context)).find(
      (c) => c.name === "wearit_session",
    )!.value,
  ).toBe(oldSession);
  await context.clearCookies({ name: "wearit_session" });
  await page.reload();
  await expect
    .poll(() =>
      events.some(
        (e) =>
          e.name === "landing_visit" &&
          e.page === landing &&
          e.key !== first.key,
      ),
    )
    .toBe(true);
  await page.goto("/discover?q=" + marker);
  await expect(page.getByRole("searchbox")).toHaveValue(marker);
  await control(page).click();
  await expect(setting(page).getByRole("status")).toContainText("is on");
  expect(events.every((e) => [landing, "/tools"].includes(e.page || ""))).toBe(
    true,
  );
  for (const event of events) {
    expect(Object.keys(event).sort()).toEqual([
      "channel",
      "key",
      "name",
      "page",
    ]);
    expect(event.key).toMatch(keyPattern);
  }
  expect(JSON.stringify(events)).not.toContain(marker);
  expect(referrers.filter(Boolean)).toEqual([]);
});

test("withdrawing consent from a private page clears identity and stops future tool events", async ({
  page,
  baseURL,
  context,
}) => {
  activeOnly();
  const { events, deletions } = await recordApprovedRequests(page, baseURL!);
  await page.goto("/about");
  await consent(page);
  await expect.poll(() => events.length).toBeGreaterThan(0);
  await page.goto("/discover?q=" + marker);
  await expect(page.getByRole("searchbox")).toHaveValue(marker);
  await control(page).click();
  await setting(page)
    .getByRole("button", { name: /Turn off/ })
    .click();
  await expect(setting(page).getByRole("status")).toContainText("is off");
  expect(deletions).toHaveLength(1);
  expect(
    await page.evaluate(() => sessionStorage.getItem("wearit_growth_landing")),
  ).toBeNull();
  expect(deletions[0].referer ?? "").not.toContain(marker);
  expect(
    (await measurementCookies(context)).map((c) => [c.name, c.value]),
  ).toEqual([["wearit_measure", "no"]]);
  const count = events.length;
  await page.goto("/outfit-budget-calculator");
  await page.getByRole("button", { name: "Calculate my budget" }).click();
  await expect(
    page.getByRole("heading", { name: "Your category caps" }),
  ).toBeVisible();
  expect(events).toHaveLength(count);
});

for (const target of ["public", "private"] as const)
  test(
    "an idle " + target + " action waits for a fresh session landing",
    async ({ page, context, baseURL }) => {
      activeOnly();
      const source = "/outfit-budget-calculator";
      let block = false;
      let release!: () => void;
      const acknowledgement = new Promise<void>((resolve) => {
        release = resolve;
      });
      const { events } = await recordApprovedRequests(
        page,
        baseURL!,
        (event) =>
          block && event.name === "landing_visit" ? acknowledgement : undefined,
      );
      await page.goto(source);
      await consent(page);
      await expect
        .poll(() =>
          page.evaluate(() => sessionStorage.getItem("wearit_growth_landing")),
        )
        .toContain(source);
      const previous = events.find((e) => e.name === "landing_visit")!;
      await context.clearCookies({ name: "wearit_session" });
      if (target === "private") {
        // Model a tool callback settling during navigation. The URL is already private while the old form and metadata are still mounted.
        await page.evaluate(
          (privatePath) => history.replaceState(history.state, "", privatePath),
          "/discover?q=" + marker,
        );
      }
      const baseline = events.length;
      block = true;
      try {
        const calculate = page.getByRole("button", {
          name: "Calculate my budget",
        });
        await calculate.click();
        await calculate.click();
        await expect
          .poll(() => events.slice(baseline).map((e) => e.name))
          .toEqual(["landing_visit"]);
        const first = events[baseline];
        expect(first.page).toBe(source);
        expect(first.channel).toBe("direct");
        expect(first.key).not.toBe(previous.key);
      } finally {
        release();
      }
      await expect
        .poll(() => events.slice(baseline).map((e) => e.name))
        .toEqual([
          "landing_visit",
          "outfit_builder_used",
          "outfit_builder_used",
        ]);
      for (const action of events.slice(baseline + 1))
        expect(action.page).toBe(target === "public" ? source : null);
      expect(JSON.stringify(events)).not.toContain(marker);
      expect(
        await page.evaluate(() =>
          sessionStorage.getItem("wearit_growth_landing"),
        ),
      ).not.toContain(marker);
    },
  );

for (const signal of ["dnt", "sec-gpc"] as const)
  test(
    signal + " overrides saved permission and new attempts to opt in",
    async ({ page, context, baseURL }) => {
      activeOnly();
      const { events, deletions } = await recordApprovedRequests(
        page,
        baseURL!,
      );
      await context.addCookies(trustedCookies(baseURL!));
      await context.setExtraHTTPHeaders({ [signal]: "1" });
      await context.addInitScript((s) => {
        Object.defineProperty(
          navigator,
          s === "dnt" ? "doNotTrack" : "globalPrivacyControl",
          { configurable: true, value: s === "dnt" ? "1" : true },
        );
      }, signal);
      await page.goto("/about");
      await expect.poll(() => deletions.length).toBeGreaterThan(0);
      await consent(page);
      await expect(setting(page).getByRole("status")).toContainText("is off");
      expect(
        (await measurementCookies(context)).map((c) => [c.name, c.value]),
      ).toEqual([["wearit_measure", "no"]]);
      expect(events).toEqual([]);
      // Consent can outlive the identifiers when a user clears only selected cookies.
      await context.addCookies([
        { name: "wearit_measure", value: "yes", url: baseURL! },
      ]);
      await page.reload();
      await expect
        .poll(
          async () =>
            (await measurementCookies(context)).find(
              (c) => c.name === "wearit_measure",
            )?.value,
        )
        .toBe("no");
      expect(events).toEqual([]);
    },
  );

test("real collector rejects cross-origin and consented invalid, private or server-only events before storage", async ({
  request,
  context,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const body = {
    name: "purchase",
    key: "e".repeat(64),
    page: "/about",
    channel: "direct",
  };
  expect(
    (
      await request.post("/api/growth", {
        headers: { origin: "https://unrelated.invalid" },
        data: body,
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/growth", { headers: { origin }, data: body })
    ).status(),
  ).toBe(204);
  if (!enabled) return;
  await context.addCookies(trustedCookies(baseURL!));
  for (const payload of [
    body,
    { ...body, name: "subscription_upgrade" },
    { ...body, name: "landing_visit", page: "/discover?q=" + marker },
    { ...body, name: "tool_result", rawSearch: marker },
  ]) {
    const res = await context.request.post("/api/growth", {
      headers: { origin },
      data: payload,
    });
    expect(res.status()).toBe(400);
    expect(res.headers()["cache-control"]).toContain("no-store");
  }
  for (const signal of ["dnt", "sec-gpc"]) {
    const blocked = await context.request.post("/api/growth", {
      headers: { origin, [signal]: "1" },
      data: body,
    });
    expect(blocked.status()).toBe(204);
  }
});

import { test, expect } from "@playwright/test";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";

test("studio language persists from gallery to creation, sign-in and pricing", async ({
  page,
}, info) => {
  test.setTimeout(160_000);
  const f = await startMerchantFixture();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const layout = async (scope) => {
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    expect.soft(overflow, scope).toBeLessThanOrEqual(0);
  };
  try {
    const mobile = info.project.name === "mobile";
    const languages = [
      [
        "fr",
        "Bibliothèque de styles",
        "Créer une campagne",
        "Adresse e-mail",
        "Annuel",
      ],
      [
        "de",
        "Stilbibliothek",
        "Kampagne erstellen",
        "E-Mail-Adresse",
        "Jährlich",
      ],
      [
        "es",
        "Biblioteca de estilos",
        "Crear campaña",
        "Correo electrónico",
        "Anual",
      ],
      [
        "it",
        "Raccolta di stili",
        "Crea campagna",
        "Indirizzo email",
        "Annuale",
      ],
    ];
    await page.goto(f.origin);
    for (const [lang, library, cta, email, year] of languages) {
      const select = page.locator("header select");
      await select.selectOption(lang);
      await expect(page).toHaveURL(f.origin + "/" + lang);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(select).toHaveValue(lang);
      await expect(page.getByRole("heading", { name: library })).toBeVisible();
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        new RegExp("/" + lang + "$"),
      );
      const gallery = page.locator("[data-style]");
      await expect(gallery).toHaveCount(12);
      expect(
        await gallery.evaluateAll(
          (items) => new Set(items.map((el) => el.offsetTop)).size,
        ),
      ).toBe(mobile ? 6 : 3);
      await layout(lang);
      await page.locator("[data-style]").last().scrollIntoViewIfNeeded();
      await page
        .locator("[data-style] img")
        .evaluateAll((imgs) => Promise.all(imgs.map((i) => i.decode())));
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
      if (lang === "de" || lang === "fr")
        await page.screenshot({
          path: info.outputPath(lang + ".png"),
          fullPage: true,
        });
      if (mobile) {
        await page.setViewportSize({ width: 320, height: 800 });
        await layout(lang + " small");
        await page.setViewportSize({ width: 390, height: 844 });
      }
      await page.getByRole("link", { name: cta, exact: true }).last().click();
      await expect(page.locator("h1")).toHaveText(cta);
      await layout(lang + " campaign");
      await page.goto(f.origin + "/login");
      await expect(page.getByLabel(email)).toBeVisible();
      await layout(lang + " login");
      await page.goto(f.origin + "/brands/pricing");
      await page.getByRole("button", { name: new RegExp(year) }).click();
      await expect(page.locator('a[href*="plan=pro_yearly"]')).toBeVisible();
      await layout(lang + " pricing");
      await page.goto(f.origin + "/personal");
      await layout(lang + " planner");
      await expect(page.locator("h1")).not.toContainText("Get the look.");
      if (mobile) await page.setViewportSize({ width: 320, height: 800 });
      for (const path of ["privacy", "terms", "refunds"]) {
        await page.goto(f.origin + "/" + path);
        const heading = await page.locator(".policy h1").innerText();
        expect(heading).not.toMatch(
          /^(Privacy policy|Terms of service|Refund policy)$/,
        );
        expect(await page.title()).toContain(heading);
        await expect(page.locator(".policy")).toContainText(
          "team@wearbrief.com",
        );
        await layout(lang + " " + path);
      }
      if (mobile) await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(f.origin + "/" + lang);
    }
    await page.locator("header select").selectOption("en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("h1")).toContainText("Create with WearBrief");
    await page.goto(f.origin + "/login?next=%2Fbrands%2Fbilling");
    await page.locator("header select").selectOption("de");
    await expect(page.getByLabel("E-Mail-Adresse")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    expect(new URL(page.url()).searchParams.get("next")).toBe(
      "/brands/billing",
    );
    await page.goto(f.origin);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const lastReel = page.locator('[data-style="ad"] video').last();
    await lastReel.scrollIntoViewIfNeeded();
    await expect(lastReel).toHaveAttribute(
      "poster",
      "/studio-films/ad-turn.webp",
    );
    await expect(page.locator("video[src]")).toHaveCount(0);
    await expect
      .poll(() =>
        page.locator("video").evaluateAll((v) => v.every((i) => i.paused)),
      )
      .toBe(true);
    expect(errors).toEqual([]);
    expect((await f.db.query("select id from brand_jobs")).rows).toHaveLength(
      0,
    );
  } finally {
    await f.close();
  }
});

import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { require as loadTypeScript } from "tsx/cjs/api";
import { startMerchantFixture } from "../brand-workspace-fixture.mjs";
const { inspectStudioVideo } = loadTypeScript(
  "../../src/lib/brands/video-media.ts",
  import.meta.url,
);

async function capture(page, info, name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from(document.images)
        .filter((img) => {
          const rect = img.getBoundingClientRect();
          return (
            rect.width &&
            rect.top < innerHeight &&
            rect.left < innerWidth &&
            rect.right > 0 &&
            rect.bottom > 0
          );
        })
        .map((img) => img.decode()),
    );
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath(name + ".png"),
    fullPage: name.startsWith("director"),
  });
}
async function finish(page, button) {
  await expect
    .poll(
      async () => {
        if (await button.isVisible()) return true;
        const refresh = page.getByRole("button", { name: "Check status" });
        if ((await refresh.isVisible()) && (await refresh.isEnabled()))
          await refresh.click();
        return button.isVisible();
      },
      { timeout: 40000, intervals: [400, 700, 1100] },
    )
    .toBe(true);
}

test("New engines carry a director preset through approval, motion, draft finishing and Scribe subtitles", async ({
  page,
}, info) => {
  test.setTimeout(160000);
  const f = await startMerchantFixture({
    mockProviders: true,
    fixtureFalBudget: "10",
  });
  const mobile = info.project.name === "mobile";
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const queries = async () =>
    (
      await f.db.query(
        "select payload,result from brand_jobs order by created_at",
      )
    ).rows;
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(f.origin);
    await link(
      mobile ? "Use Motion control preset" : "Use Streetwear walk preset",
    ).click();
    await link("Log in to add your photo").click();
    await page.getByLabel("Email address").fill(f.email);
    await page.getByLabel("Password", { exact: true }).fill(f.password);
    await button("Sign in").click();
    await expect(page).toHaveURL(/view=video.*preset=director-/);
    await page
      .getByLabel("Upload product photo")
      .setInputFiles("public/home-studio/ivory-blazer-upload.webp");
    await page.getByLabel("Product name").fill("Ivory blazer");
    await page.getByRole("checkbox", { name: /permission/ }).check();
    await button("Set up your scene").click();
    await expect(page).toHaveURL(/campaign=[\w-]+/);
    const params = new URL(page.url()).searchParams;
    const workspace = params.get("workspace"),
      campaign = params.get("campaign");
    const order = randomUUID();
    await f.db.query(
      "insert into brand_checkout_orders(id,owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit) select $1,owner_id,id,gen_random_uuid(),'pro','price_fixture',29900,350,500,3 from brand_workspaces where id=$2",
      [order, workspace],
    );
    await f.db.query(
      "select brand_confirm_payment($1,$2,$3,'cus_fixture',29900,$4)",
      [order, "cs_" + order, "pi_" + order, new Date().toISOString()],
    );
    await page.reload();

    await expect(page.getByLabel("Preview quality")).toHaveValue("banana-3");
    if (mobile) {
      await expect(page.getByLabel("Video engine")).toHaveValue("video-motion");
      await page
        .locator('input[accept="video/mp4"]')
        .setInputFiles("public/studio-films/movement.mp4");
      await expect(page.getByLabel("Video duration")).toHaveValue("7");
    } else {
      await expect(button("Streetwear")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(button("Tracking")).toHaveAttribute("aria-pressed", "true");
      await page.getByLabel("Video engine").selectOption("video-draft");
    }
    await capture(page, info, "director-engine");
    await page.getByRole("checkbox", { name: /preview cost/ }).check();
    await button("Generate preview").click();
    await finish(page, button("Approve preview"));
    await button("Approve preview").click();
    await page.getByRole("checkbox", { name: /video cost/ }).check();
    await page
      .getByLabel("Render engine")
      .selectOption(mobile ? "motion-transfer" : "classic");
    await expect(
      page.getByRole("checkbox", { name: /video cost/ }),
    ).not.toBeChecked();
    expect(await queries()).toHaveLength(1);
    await page
      .getByLabel("Render engine")
      .selectOption(mobile ? "video-motion" : "video-draft");
    await page.getByRole("checkbox", { name: /video cost/ }).check();
    await button(mobile ? "Generate video" : "Generate 480p draft").click();
    if (!mobile) {
      await finish(page, button("Approve draft"));
      const draft = (await queries())[1];
      expect(draft.payload.model).toBe("video-draft");
      const api = f.origin + "/api/brands/generate";
      const info = await (
        await page.request.get(api + "?workspace=" + workspace)
      ).json();
      const q = info.quotes.find(
        (q) => q.key === "video-finish" && q.durationSeconds === 5,
      );
      const submit = () =>
        page.request.post(api, {
          data: {
            model: "video-finish",
            draftAssetId: draft.result.assetId,
            director: draft.payload.director,
            productId: draft.payload.productId,
            sourceAssetId: draft.payload.sourceId,
            workspaceId: workspace,
            campaignId: campaign,
            requestKey: randomUUID(),
            ratio: "9:16",
            durationSeconds: 5,
            rightsConfirmed: true,
            confirmVideo: true,
            confirmPremium: true,
            confirmCredits: q.credits,
            confirmUsd: q.estimatedUsd,
          },
        });
      expect((await submit()).status()).toBe(400);
      await button("Approve draft").click();
      await expect(button("Render 1080p finish")).toBeDisabled();
      expect(await queries()).toHaveLength(2);
      await page.reload();
      await page.getByRole("checkbox", { name: /video cost/ }).check();
      await button("Render 1080p finish").click();
    }
    await finish(page, button("Approve video"));
    await button("Approve video").click();
    await link("Make UGC ad").click();
    await page
      .getByRole("button", {
        name: mobile ? /Creator dialogue/ : /Studio voiceover/,
      })
      .click();
    await page.getByLabel("Spoken script").fill("Ready. Go.");
    await page.getByRole("checkbox", { name: /permission/ }).check();
    await button("Generate ad").click();
    await expect(button("Check status")).toBeVisible();
    await button("Check status").click();
    await page.reload();
    await finish(page, button("Approve ad"));
    await expect
      .poll(() =>
        page
          .getByLabel("Spoken ad preview")
          .evaluate((el) => el.textTracks[0]?.cues?.[0]?.startTime),
      )
      .toBeCloseTo(0.32, 2);
    await button("Approve ad").click();
    await link("Campaign").click();
    const download = page.waitForEvent("download");
    await button("Download campaign ZIP").click();
    const zipped = unzipSync(await readFile(await (await download).path()));
    expect(
      Buffer.from(
        zipped[Object.keys(zipped).find((k) => k.endsWith(".srt"))],
      ).toString(),
    ).toContain("00:00:00,320");
    expect((await queries()).map((j) => j.payload.model)).toEqual(
      mobile
        ? ["banana-3", "video-motion", "ugc-muse"]
        : ["banana-3", "video-draft", "video-finish", "ugc-voice"],
    );
    expect(errors).toEqual([]);
    expect(f.errors).toEqual([]);
  } finally {
    await f.close();
  }
});
test("Fashion Director verifies the scene, approval and cost before animating a campaign", async ({
  page,
}, info) => {
  test.setTimeout(160000);
  const f = await startMerchantFixture({
    mockProviders: true,
    fixtureFalBudget: "10",
  });
  const mobile = info.project.name === "mobile";
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const queries = async () =>
    (
      await f.db.query(
        "select payload,result from brand_jobs order by created_at",
      )
    ).rows;
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(f.origin);
    if (mobile) await link("Create campaign").last().click();
    else
      await page.getByRole("link", { name: /AI Video.*Create video/ }).click();
    await link("Log in to add your photo").click();
    await page.getByLabel("Email address").fill(f.email);
    await page.getByLabel("Password", { exact: true }).fill(f.password);
    await button("Sign in").click();
    await expect(page).toHaveURL(
      mobile ? /view=campaign/ : /view=video.*preset=director/,
    );
    await page
      .getByLabel("Upload product photo")
      .setInputFiles("public/home-studio/ivory-blazer-upload.webp");
    await page.getByLabel("Product name").fill("Ivory blazer");
    await page.getByRole("checkbox", { name: /permission/ }).check();
    await button(mobile ? "Create campaign" : "Set up your scene").click();
    await expect(page).toHaveURL(/campaign=[\w-]+/);
    const params = new URL(page.url()).searchParams;
    const workspace = params.get("workspace"),
      campaign = params.get("campaign");
    const order = randomUUID();
    await f.db.query(
      "insert into brand_checkout_orders(id,owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit) select $1,owner_id,id,gen_random_uuid(),'pro','price_fixture',29900,350,500,3 from brand_workspaces where id=$2",
      [order, workspace],
    );
    await f.db.query(
      "select brand_confirm_payment($1,$2,$3,'cus_fixture',29900,$4)",
      [order, "cs_" + order, "pi_" + order, new Date().toISOString()],
    );
    await page.reload();
    if (mobile)
      await page.getByRole("link", { name: /AI Fashion Director/ }).click();
    await expect(link("AI Fashion Director")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(button("Generate preview")).toBeDisabled();
    await expect(button("Generate video")).toHaveCount(0);
    await capture(page, info, "director");
    if (!mobile) {
      const size = page.viewportSize();
      for (const width of [320, 768, 1024]) {
        await page.setViewportSize({ width, height: 830 });
        await capture(page, info, "director-" + width);
      }
      await page.setViewportSize(size);
    }
    await button("Choose model, Elena").click();
    await capture(page, info, "model-picker");
    if (mobile)
      await page
        .getByLabel("Upload model photo")
        .setInputFiles("public/home-studio/ivory-blazer-model.webp");
    else await button("Maya").click();
    await button("Choose location, Paris street").click();
    await capture(page, info, "place-picker");
    if (!mobile) {
      await page.getByLabel("Describe a location").fill("Stone terrace");
      await button("Use location").click();
      await button("Choose location, Stone terrace").click();
    }
    if (mobile)
      await page
        .getByLabel("Upload location photo")
        .setInputFiles("public/editorial/winter-edit.webp");
    else await button("Hotel lounge").click();
    const line = "Walk past the window, turn towards the light and pause.";
    await page.getByLabel("Video engine").selectOption("classic");
    await page.getByLabel("Preview quality").selectOption("standard");
    await button("Custom").click();
    await page.getByLabel("Describe the video").fill(line);
    if (mobile) await page.getByLabel("Video duration").selectOption("10");
    else await page.getByLabel("Video format").selectOption("16:9");
    expect(await queries()).toHaveLength(0);
    await page.getByRole("checkbox", { name: /preview cost/ }).check();
    await button("Generate preview").click();
    await expect(button("Check status")).toBeVisible();
    await page.reload();
    await finish(page, button("Approve preview"));
    await expect(button("Generate video")).toHaveCount(0);
    await capture(page, info, "director-review");
    await expect(button("Approve preview")).toBeEnabled();
    await button("Compare").click();
    await expect(button("Approve preview")).toBeDisabled();
    await button("Show result").click();
    await expect(button("Approve preview")).toBeEnabled();
    const first = await queries();
    expect(first).toHaveLength(1);
    const { director, productId } = first[0].payload;
    expect(director.prompt).toEqual(line);
    if (mobile) {
      const assets = (
        await f.db.query(
          "select kind,metadata,id from brand_assets where id in ($1,$2)",
          [director.model, director.location],
        )
      ).rows;
      expect(assets.find((a) => a.id === director.model)?.kind).toBe("model");
      expect(
        assets.find((a) => a.id === director.location)?.metadata.purpose,
      ).toBe("location-reference");
    } else
      expect(director).toMatchObject({
        model: "maya",
        location: "lounge",
        ratio: "16:9",
      });
    const preview = first[0].result.assetId;
    const { quotes } = await (
      await page.request.get(
        f.origin + "/api/brands/generate?workspace=" + workspace,
      )
    ).json();
    const q = quotes.find((item) =>
      mobile
        ? item.key === "video-minimax" && item.durationSeconds === 10
        : item.key === "video-standard",
    );
    const submit = (scene) =>
      page.request.post(f.origin + "/api/brands/generate", {
        data: {
          workspaceId: workspace,
          requestKey: randomUUID(),
          campaignId: campaign,
          productId,
          sourceAssetId: preview,
          model: q.key,
          director: scene,
          ratio: director.ratio,
          rightsConfirmed: true,
          confirmVideo: true,
          confirmPremium: q.premium,
          confirmCredits: q.credits,
          confirmUsd: q.estimatedUsd,
          ...(mobile
            ? { durationSeconds: 10, adPrompt: line }
            : { motionPrompt: line }),
        },
      });
    expect((await submit(director)).status()).toBe(400);
    await button("Approve preview").click();
    await expect(button("Generate video")).toBeDisabled();
    expect(
      (await submit({ ...director, prompt: "A different scene" })).status(),
    ).toBe(400);
    expect(await queries()).toHaveLength(1);
    await button("Edit scene").click();
    await expect(page.getByLabel("Describe the video")).toHaveValue(line);
    await page.getByLabel("Describe the video").fill("An unapproved brief");
    await expect(button("Generate video")).toHaveCount(0);
    await button("Back to preview").click();
    await expect(page.getByText(line)).toBeVisible();
    await page.getByRole("checkbox", { name: /video cost/ }).check();
    await button("Generate video").click();
    await finish(page, button("Approve video"));
    await button("Approve video").click();
    await expect(link("Download video")).toHaveAttribute("href", /download=1/);
    await page.reload();
    await expect(link("Download video")).toBeVisible();
    const jobs = await queries();
    expect(jobs).toHaveLength(2);
    expect(jobs[1].payload).toMatchObject({
      sourceId: preview,
      videoRatio: director.ratio,
      director,
      model: q.key,
      campaignId: campaign,
    });
    expect(jobs[1].payload[mobile ? "adPrompt" : "motionPrompt"]).toBe(line);
    await link("Open campaign").click();
    await expect(link("Animate approved photo")).toHaveAttribute(
      "href",
      new RegExp("source=" + preview),
    );
    await expect(button("Download campaign ZIP")).toBeEnabled();
    await expect(page.getByAltText("Approved campaign photo")).toHaveAttribute(
      "src",
      new RegExp(preview),
    );
    const download = page.waitForEvent("download");
    await button("Download campaign ZIP").click();
    const zipped = unzipSync(await readFile(await (await download).path()));
    const entries = Object.keys(zipped);
    expect(entries).toHaveLength(2);
    expect(entries.some((file) => file.startsWith("Photos/photo-"))).toBe(true);
    const video = entries.find((file) => file.startsWith("Videos/video-"));
    expect(video).toMatch(/\.mp4$/);
    expect(zipped[video].length).toBeGreaterThan(0);
    await expect(
      page.getByRole("link", { name: /AI Fashion Director/ }),
    ).toHaveAttribute("href", /preset=director/);
    await page
      .getByRole("region", { name: "Campaign workspace" })
      .getByRole("link", { name: /UGC Ads/ })
      .click();
    await expect(button("Approved look 1")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByAltText("Approved campaign photo")).toHaveAttribute(
      "src",
      new RegExp(preview),
    );
    expect(await queries()).toHaveLength(2);
    expect(f.errors).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await f.close();
  }
});

test("one campaign reuses a portrait in video and creator ads with editable subtitles and ZIP export", async ({
  page,
}, info) => {
  test.setTimeout(160000);
  const f = await startMerchantFixture({
    mockProviders: true,
    mockMerchantPage: true,
    fixtureFalBudget: "10",
  });
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const mobile = info.project.name === "mobile";
  try {
    await page.goto(f.origin);
    await expect(
      page.getByRole("heading", { name: /Create with WearBrief/ }),
    ).toBeVisible();
    await capture(page, info, "explore");
    if (!mobile) {
      for (const width of [320, 768, 1024]) {
        await page.setViewportSize({ width, height: 830 });
        await capture(page, info, "explore-" + width);
      }
      await page.setViewportSize({ width: 1440, height: 960 });
    }
    expect((await f.db.query("select id from brand_jobs")).rows).toHaveLength(
      0,
    );
    if (mobile) {
      await button("Open menu").click();
      await expect(
        page.getByRole("navigation", { name: "Studio navigation" }),
      ).toBeVisible();
      await button("Close menu").click();
    } else {
      await button("Studio guide").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await button("Hide sidebar").click();
      await button("Show sidebar").click();
    }
    await expect(
      page.getByRole("button", { name: /^(Play|Pause) / }),
    ).toHaveCount(0);
    const films = page.locator(
      "video[autoplay][loop][playsinline]:not([controls])",
    );
    await expect(films).toHaveCount(10);
    await expect(page.locator('[data-style="ad"] video[src]')).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    for (const film of await films.all()) {
      await film.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          film.evaluate((v) => v.muted && !v.paused && v.currentTime > 0),
        )
        .toBe(true);
    }
    await page
      .getByRole("slider", { name: "Compare product with try-on" })
      .press("ArrowRight");
    await expect(
      page.getByRole("slider", { name: "Compare product with try-on" }),
    ).toHaveValue("43");
    await expect(link("Use Streetwear walk preset")).toHaveAttribute(
      "href",
      /preset=director-street/,
    );
    await expect(link("Use Motion control preset")).toHaveAttribute(
      "href",
      /preset=director-motion/,
    );
    await page
      .getByRole("heading", { name: "See the techniques" })
      .scrollIntoViewIfNeeded();
    await capture(page, info, "examples");
    const library = page.getByRole("region", { name: "Style library" });
    await expect(library.getByRole("button")).toHaveCount(0);
    const cards = library.locator("[data-style]");
    await expect(cards).toHaveCount(12);
    await expect(library.locator('[data-style="portrait"] img')).toHaveCount(6);
    const ads = library.locator('[data-style="ad"] video');
    await expect(ads).toHaveCount(6);
    const sources = await ads.evaluateAll((videos) =>
      videos.map((video) => {
        const url = new URL(video.closest("a").href);
        const id = url.searchParams.get("preset");
        const base = location.origin + "/studio-films/ad-" + id;
        return url.searchParams.get("view") === "video" &&
          video.currentSrc === base + ".mp4" &&
          video.poster === base + ".webp" &&
          video.duration > 8 &&
          video.videoWidth / video.videoHeight === 0.8
          ? id
          : null;
      }),
    );
    expect(sources).toEqual([
      "cinema",
      "walk",
      "push",
      "runway",
      "detail",
      "turn",
    ]);
    expect(
      await cards.evaluateAll((els) =>
        els.map((el) => el.dataset.style[0]).join(""),
      ),
    ).toBe("papaapappapa");
    await library.scrollIntoViewIfNeeded();
    await capture(page, info, "library");
    const runway = link("Runway walk · video");
    await runway.scrollIntoViewIfNeeded();
    const reel = runway.locator("video");
    await expect.poll(() => reel.evaluate((v) => !v.paused)).toBe(true);
    for (const [time, phase] of [
      [0.2, "opening"],
      [3, "headline"],
      [7, "shop"],
    ]) {
      await reel.evaluate((v, t) => {
        v.currentTime = t;
      }, time);
      await expect(reel).toHaveAttribute("data-phase", phase);
    }
    await runway.click();
    await expect(button("Runway walk")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("video")).toHaveAttribute(
      "src",
      "/studio-films/ad-runway.mp4",
    );
    await capture(page, info, "runway-preset");
    await button("Street walk").click();
    await expect(page.locator("video")).toHaveAttribute(
      "src",
      "/studio-films/ad-walk.mp4",
    );
    expect((await f.db.query("select id from brand_jobs")).rows).toHaveLength(
      0,
    );
    await page.goto(f.origin);
    await expect(link("Studio portrait · photo")).toHaveCount(1);
    await link("Window light · photo").click();
    await link("Log in to add your photo").click();
    await page.getByLabel("Email address").fill(f.email);
    await page.getByLabel("Password", { exact: true }).fill(f.password);
    await button("Sign in").click();
    await expect(page).toHaveURL(/view=photo.*preset=natural/);
    await expect(button("Window light")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await capture(page, info, "intake");
    if (mobile) {
      await page
        .getByLabel("Upload product photo")
        .setInputFiles("public/home-studio/ivory-blazer-upload.webp");
      await page.getByLabel("Product name").fill("Ivory blazer");
    } else {
      await button("Product URL").click();
      await page
        .getByLabel("Product page URL")
        .fill("https://store.fixture.com/products/ivory-blazer");
    }
    await page.getByRole("checkbox", { name: /permission/ }).check();
    await button("Continue to studio").click();
    await expect(page).toHaveURL(/campaign=[\w-]+/);
    const params = new URL(page.url()).searchParams;
    const workspace = params.get("workspace"),
      campaign = params.get("campaign");
    await expect(link("View billing")).toBeVisible();
    expect((await f.db.query("select id from brand_jobs")).rows).toHaveLength(
      0,
    );
    expect(
      (
        await page.request.get(
          f.origin +
            "/brands/dashboard?workspace=" +
            randomUUID() +
            "&campaign=" +
            campaign,
        )
      ).status(),
    ).toBe(404);
    expect(
      (
        await page.request.get(
          f.origin + "/api/brands/generate?workspace=" + randomUUID(),
        )
      ).ok(),
    ).toBe(false);
    const quote = await (
      await page.request.get(
        f.origin + "/api/brands/generate?workspace=" + workspace,
      )
    ).json();
    expect(quote.quotes.map((q) => q.key)).toEqual(
      expect.arrayContaining(["talking-ad", "video-fashion-film-audio"]),
    );
    expect(quote.quotes.map((q) => q.key)).toEqual(
      expect.arrayContaining([
        "video-motion",
        "motion-transfer",
        "video-kling45",
        "video-muse",
        "video-draft",
        "video-finish",
        "ugc-muse",
        "ugc-voice",
      ]),
    );
    expect(quote.quotes.some((q) => q.key === "video-upscale")).toBe(false);
    const order = randomUUID();
    await f.db.query(
      "insert into brand_checkout_orders(id,owner_id,workspace_id,request_key,plan,price_id,list_cents,generation,research,workspace_limit) select $1,owner_id,id,gen_random_uuid(),'pro','price_fixture',29900,350,500,3 from brand_workspaces where id=$2",
      [order, workspace],
    );
    await f.db.query(
      "select brand_confirm_payment($1,$2,$3,'cus_fixture',29900,$4)",
      [order, "cs_" + order, "pi_" + order, new Date().toISOString()],
    );
    await page.reload();
    await expect(button("Generate photo")).toBeDisabled();
    await expect(page.getByText("JPEG · 4:5")).toBeVisible();
    await expect(page.getByLabel("Quality")).toHaveValue("banana-3");
    await capture(page, info, "photo");
    await page.getByLabel("Quality").selectOption("standard");
    await page.locator("summary").click();
    if (mobile)
      await page
        .getByLabel("Adult model reference")
        .setInputFiles("public/home-studio/ivory-blazer-model.webp");
    await page.getByLabel("Photographer’s notes").fill("Soft shadows");
    await page.getByRole("checkbox", { name: /permission/ }).check();
    await button("Generate photo").click();
    await expect(button("Check status")).toBeVisible();
    await page.reload();
    await finish(page, button("Approve photo"));
    await button("Compare").click();
    await page
      .getByRole("slider", { name: "Reveal original photo" })
      .press("ArrowLeft");
    await expect(page.getByRole("slider")).toHaveValue("49");
    await button("Show result").click();
    await button("Approve photo").click();
    await expect(link("Download photo")).toHaveAttribute("href", /download=1/);
    const photo = (await link("Download photo").getAttribute("href"))
      .split("?")[0]
      .split("/")
      .pop();
    const still = await page.request.get(
      f.origin + (await link("Download photo").getAttribute("href")),
    );
    expect(still.ok()).toBe(true);
    expect((await still.body()).subarray(0, 2).toString("hex")).toBe("ffd8");
    const noConsent = await page.request.post(
      f.origin + "/api/brands/generate",
      {
        data: {
          requestKey: randomUUID(),
          workspaceId: workspace,
          campaignId: campaign,
          productId: randomUUID(),
          sourceAssetId: photo,
          model: "talking-ad",
          script: "New release",
          rightsConfirmed: true,
          confirmUsd: 1,
          confirmCredits: 1,
          confirmVideo: true,
        },
      },
    );
    expect(noConsent.status()).toBe(400);
    expect((await noConsent.json()).error).toContain("permission");
    await expect(link("Make UGC ad")).toHaveAttribute(
      "href",
      new RegExp("source=" + photo),
    );
    await link("Animate photo").click();
    await expect(page).toHaveURL(new RegExp("source=" + photo));
    await expect(button("Approved photo 1")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await button("Runway walk").click();
    await page.getByLabel("Duration").selectOption("30");
    await expect(page.getByText("MP4 · 30s")).toBeVisible();
    await expect(page.getByLabel("Quality")).toHaveValue("video-muse");
    await page.getByLabel("Quality").selectOption("video-minimax");
    await expect(page.getByLabel("Quality")).toHaveValue("video-minimax");
    if (!mobile) {
      await page.getByLabel("Duration").selectOption("5");
      await page.getByLabel("Quality").selectOption("video-standard");
    }
    await capture(page, info, "video");
    await page.getByRole("checkbox", { name: /permission/ }).check();
    await button("Generate video").click();
    await finish(page, button("Approve video"));
    await button("Approve video").click();
    await expect(link("Download video")).toHaveAttribute("href", /download=1/);
    const clip = await page.request.get(
      f.origin + (await link("Download video").getAttribute("href")),
    );
    expect(clip.ok()).toBe(true);
    expect((await clip.body()).subarray(4, 8).toString()).toBe("ftyp");
    const jobs = (
      await f.db.query("select payload from brand_jobs where workspace_id=$1", [
        workspace,
      ])
    ).rows;
    expect(jobs).toHaveLength(2);
    expect(
      jobs.find((j) => j.payload.model === "standard").payload,
    ).toMatchObject({ photoPrompt: "Soft shadows", lighting: "Window light" });
    if (mobile)
      expect(
        jobs.find((j) => j.payload.model === "standard").payload.modelAssetId,
      ).toBeTruthy();
    expect(
      jobs.find(
        (j) =>
          j.payload.model === (mobile ? "video-minimax" : "video-standard"),
      ).payload,
    ).toMatchObject({
      sourceId: photo,
      motion: "Runway walk",
      ...(mobile && { durationSeconds: 30 }),
    });
    await page.reload();
    await expect(link("Download video")).toBeVisible();
    await page.goto(f.origin + "/brands/dashboard?view=projects");
    await expect(
      page.getByRole("link", { name: /ivory blazer/i }).first(),
    ).toBeVisible();
    await page.getByRole("link", { name: /Videos for Ivory blazer/i }).click();
    await expect(link("Download video")).toBeVisible();
    await link("Campaign").click();
    const hub = page.getByRole("region", { name: "Campaign workspace" });
    await expect(hub.getByText("1 approved · Open studio")).toHaveCount(2);
    await capture(page, info, "campaign");
    await hub.getByRole("link", { name: /UGC Ads/ }).click();
    await expect(button("Approved look 1")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    if (mobile)
      await page.getByRole("button", { name: /Spoken intro/ }).click();
    else await page.getByRole("button", { name: /Creator try-on/ }).click();
    await expect(button("Generate ad")).toBeDisabled();
    await page.getByLabel("Spoken script").fill("wear ".repeat(25));
    await expect(page.getByLabel("Spoken script")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    const line = "Meet our ivory blazer. Watch how it moves when I turn.";
    await page.getByLabel("Spoken script").fill(line);
    if (!mobile) await page.evaluate(() => scrollTo(0, 0));
    await capture(page, info, "ugc");
    await page.getByRole("checkbox", { name: /permission/ }).check();
    await button("Generate ad").click();
    await expect(button("Check status")).toBeVisible();
    await page.reload();
    await finish(page, button("Approve ad"));
    await expect(button("Approve ad")).toBeEnabled();
    await expect(page.getByLabel("Spoken script")).toHaveValue(line);
    await expect
      .poll(() =>
        page
          .getByLabel("Spoken ad preview")
          .evaluate((el) => el.textTracks[0]?.cues?.length),
      )
      .toBeGreaterThan(1);
    await button("Subtitles on").click();
    await expect(button("Subtitles off")).toBeVisible();
    await button("Subtitles off").click();
    await page.getByText("Edit subtitles", { exact: true }).click();
    const correction = "Meet our ivory blazer. See how it moves when I turn.";
    await page.getByLabel("Subtitle text").fill(correction);
    await button("Save subtitles").click();
    await expect(
      page.getByText("Subtitles saved to this campaign."),
    ).toBeVisible();
    await button("Approve ad").click();
    await expect(link("Original MP4")).toBeVisible();
    await page.reload();
    await page.getByText("Edit subtitles", { exact: true }).click();
    await expect(page.getByLabel("Subtitle text")).toHaveValue(correction);
    async function download(name) {
      const event = page.waitForEvent("download", { timeout: 45000 });
      await button(name).click();
      return readFile(await (await event).path());
    }
    const srt = await download("Download SRT");
    expect(srt.toString()).toContain("See how");
    expect(srt.toString()).toContain(" --> ");
    const encoded = await download("Download captioned MP4");
    const movie = inspectStudioVideo(encoded);
    expect(movie.hasAudio).toBe(true);
    expect(movie.pictureDurationSeconds).toBeCloseTo(mobile ? 15 : 10, 0);
    // Decode the same instant with no browser caption tracks. The label must
    // be in the exported pixels, not just visible in the studio player.
    const difference = await page
      .getByLabel("Spoken ad preview")
      .evaluate(async (preview, data) => {
        const cue = preview.textTracks[0].cues[0];
        const seconds = (cue.startTime + cue.endTime) / 2;
        async function frame(src) {
          const video = document.createElement("video");
          video.muted = true;
          video.playsInline = true;
          await new Promise((resolve, reject) => {
            video.onloadedmetadata = () => {
              video.currentTime = seconds;
            };
            video.onseeked = resolve;
            video.onerror = reject;
            video.src = src;
          });
          const canvas = document.createElement("canvas");
          canvas.width = 180;
          canvas.height = 300;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(video, 0, 0, 180, 300);
          return ctx.getImageData(0, 0, 180, 300).data;
        }
        const before = await frame(preview.currentSrc);
        const after = await frame("data:video/mp4;base64," + data);
        function change(row) {
          let total = 0;
          const start = row * 180 * 4;
          const size = 48 * 180 * 4;
          for (let i = start; i < start + size; i++)
            total += Math.abs(before[i] - after[i]);
          return total / size;
        }
        return change(198) - change(45);
      }, encoded.toString("base64"));
    expect(difference).toBeGreaterThan(1);
    await link("Campaign").click();
    const files = unzipSync(await download("Download campaign ZIP"));
    expect(Object.keys(files)).toHaveLength(5);
    expect(Object.keys(files).some((key) => key.startsWith("Photos/"))).toBe(
      true,
    );
    expect(Object.keys(files).some((key) => key.startsWith("Videos/"))).toBe(
      true,
    );
    const subtitle = Object.keys(files).find((key) => key.endsWith(".srt"));
    expect(Buffer.from(files[subtitle])).toEqual(srt);
    expect(
      Buffer.from(files[subtitle.replace(".srt", ".txt")]).toString(),
    ).toBe(line);
    const saved = (
      await f.db.query(
        "select payload from brand_jobs where workspace_id=$1 order by created_at desc",
        [workspace],
      )
    ).rows;
    expect(saved).toHaveLength(3);
    expect(saved[0].payload).toMatchObject({
      campaignId: campaign,
      sourceId: photo,
      creatorConsent: true,
      model: mobile ? "video-fashion-film-audio" : "talking-ad",
    });
    await link("Video").click();
    await expect(link("Download video")).toBeVisible();
    await expect(link("Original MP4")).toHaveCount(0);
    if (!mobile) {
      // A finished photograph can also be animated without ordering a new still.
      await page.goto(f.origin + "/brands/dashboard?view=video&preset=turn");
      await page
        .getByLabel("Upload product photo")
        .setInputFiles("public/studio-scroll/shirt-studio.webp");
      await page.getByRole("checkbox", { name: /permission/ }).check();
      await button("Continue to studio").click();
      await expect(button("Studio turn")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(button("Original product")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await page.getByRole("checkbox", { name: /permission/ }).check();
      await button("Generate video").click();
      await finish(page, button("Approve video"));
      const direct = (
        await f.db.query(
          "select payload from brand_jobs where workspace_id=$1 order by created_at desc",
          [workspace],
        )
      ).rows;
      expect(direct).toHaveLength(4);
      expect(direct[0].payload.motion).toBe("Slow studio turn");
    }
    await page.goto(f.origin);
    await link("Create campaign").last().click();
    await expect(
      page.getByRole("heading", { name: "Create campaign" }),
    ).toBeVisible();
    await capture(page, info, "create-campaign");
    await page
      .getByLabel("Upload product photo")
      .setInputFiles("public/home-studio/ivory-blazer-upload.webp");
    await page.getByRole("checkbox", { name: /permission/ }).check();
    await button("Create campaign").click();
    await expect(button("Download campaign ZIP")).toBeDisabled();
    const fresh = new URL(page.url()).searchParams.get("campaign");
    expect(fresh).toBeTruthy();
    expect(fresh).not.toBe(campaign);
    const otherProduct = (
      await f.db.query("select product_id from brand_campaigns where id=$1", [
        fresh,
      ])
    ).rows[0].product_id;
    const crossCampaign = await page.request.post(
      f.origin + "/api/brands/generate",
      {
        data: {
          requestKey: randomUUID(),
          workspaceId: workspace,
          campaignId: fresh,
          productId: otherProduct,
          sourceAssetId: photo,
          model: "talking-ad",
          script: line,
          rightsConfirmed: true,
          creatorConsent: true,
          confirmUsd: 1.12,
          confirmCredits: 23,
          confirmPremium: true,
          confirmVideo: true,
        },
      },
    );
    expect(crossCampaign.status()).toBe(400);
    expect((await crossCampaign.json()).error).toContain("campaign");
    await hub.getByRole("link", { name: /UGC Ads/ }).click();
    await expect(button("Generate ad")).toHaveCount(0);
    await link("Create a creator photo").click();
    await expect(button("Creator try-on")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByText("JPEG · 9:16")).toBeVisible();
    await page.getByRole("checkbox", { name: /permission/ }).check();
    await button("Generate photo").click();
    await finish(page, button("Approve photo"));
    await button("Approve photo").click();
    await expect(link("Make UGC ad")).toBeVisible();
    const nextFrame = new URL(
      await link("Make UGC ad").getAttribute("href"),
      f.origin,
    ).searchParams.get("source");
    if (mobile) await link("Make UGC ad").click();
    else
      await page
        .getByRole("navigation", { name: "Studio navigation" })
        .getByRole("link", { name: "UGC Ads" })
        .click();
    await expect(page).toHaveURL(new RegExp("source=" + nextFrame));
    await expect(button("Approved look 1")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(button("Generate ad")).toBeDisabled();
    const freshJobs = (
      await f.db.query(
        "select payload from brand_jobs where payload->>'campaignId'=$1",
        [fresh],
      )
    ).rows;
    expect(freshJobs).toHaveLength(1);
    expect(freshJobs[0].payload.photoPrompt).toContain("Candid creator try-on");
    expect(f.errors).toEqual([]);
    expect(pageErrors).toEqual([]);
  } finally {
    await f.close();
  }
});

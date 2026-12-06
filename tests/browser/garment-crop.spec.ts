import { expect, test } from "@playwright/test";
import sharp from "sharp";

test("tapping the right-hand garment produces a crop of its pixels on this device", async ({
  page,
}) => {
  const file = await sharp({
    create: { width: 200, height: 150, channels: 3, background: "red" },
  })
    .composite([
      {
        input: await sharp({
          create: { width: 100, height: 150, channels: 3, background: "blue" },
        })
          .png()
          .toBuffer(),
        left: 100,
        top: 0,
      },
    ])
    .png()
    .toBuffer();
  let paid = 0;
  await page.route("**/api/shopping", (route) => {
    if (route.request().method() === "POST") paid++;
    return route.fulfill({ json: { jobs: [] } });
  });
  await page.goto("/find-outfits-from-screenshot");
  await page
    .getByLabel("Outfit screenshot")
    .setInputFiles({
      name: "garments.png",
      mimeType: "image/png",
      buffer: file,
    });
  await page
    .getByRole("button", { name: "Select a piece in the photo" })
    .click();
  const frame = page.getByRole("button", {
    name: "Position garment selection",
  });
  await expect(frame.getByRole("img")).toBeVisible();
  const box = (await frame.boundingBox())!;
  await frame.click({
    position: {
      x: Math.floor(box.width * 0.8),
      y: Math.floor(box.height * 0.5),
    },
  });
  await page.getByRole("button", { name: "Use this piece" }).click();
  const preview = page.getByRole("img", {
    name: "Selected portion of the outfit screenshot",
  });
  await expect(
    page.getByText("This piece is selected for your next search."),
  ).toBeVisible();
  const values = await preview.evaluate(async (el) => {
    const bitmap = await createImageBitmap(
      await (await fetch((el as HTMLImageElement).src)).blob(),
    );
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    const rgb = Array.from(ctx.getImageData(0, 0, 1, 1).data);
    bitmap.close();
    return { width: canvas.width, rgb };
  });
  expect(values.width).toBe(90);
  expect(values.rgb[0]).toBeLessThan(15);
  expect(values.rgb[2]).toBeGreaterThan(240);
  expect(paid).toBe(0);
});

import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { readFile } from "node:fs/promises";

test("public product cleanup produces a real transparent PNG locally", async ({
  page,
}) => {
  const remote: string[] = [];
  page.on("request", (r) => {
    if (
      r.method() === "POST" &&
      /\/api\/brands\/|fal\.run|api\.fal\.ai/i.test(r.url())
    )
      remote.push(r.url());
  });
  await page.goto("/brands/tools/product-photo-cleanup");
  await expect(
    page.getByRole("heading", {
      name: "Free product photo background remover for clothing",
    }),
  ).toBeVisible();
  const tool = page.getByRole("region", {
    name: "Remove a product background",
  });
  await tool.getByRole("button", { name: "Try the jacket sample" }).click();
  const link = tool.getByRole("link", { name: "Download transparent PNG" });
  await expect(link).toBeVisible();
  await expect(
    tool.getByRole("img", { name: "Product with transparent background" }),
  ).toBeVisible();
  const width = 12,
    height = 12,
    pixels = Buffer.alloc(width * height * 3, 255);
  for (let y = 3; y < 9; y++)
    for (let x = 3; x < 9; x++)
      pixels.fill(25, (y * width + x) * 3, (y * width + x + 1) * 3);
  pixels.fill(255, (5 * width + 5) * 3, (5 * width + 6) * 3);
  const bytes = await sharp(pixels, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
  await tool
    .getByLabel("Choose a product photo")
    .setInputFiles({
      name: "test-lining.png",
      mimeType: "image/png",
      buffer: bytes,
    });
  await expect(tool.getByText("Original · 12 × 12")).toBeVisible();
  const wait = page.waitForEvent("download");
  await link.click();
  const downloaded = await wait;
  expect(downloaded.suggestedFilename()).toBe(
    "wearbrief-test-lining-transparent.png",
  );
  const result = await sharp(await readFile((await downloaded.path())!))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect([result.info.width, result.info.height]).toEqual([12, 12]);
  const rgba = (x: number, y: number) =>
    Array.from(
      result.data.subarray((y * width + x) * 4, (y * width + x + 1) * 4),
    );
  expect(rgba(0, 0)[3]).toBe(0);
  expect(rgba(4, 4)).toEqual([25, 25, 25, 255]);
  expect(rgba(5, 5)).toEqual([255, 255, 255, 255]);
  await tool.getByLabel("Export size").selectOption("2");
  await expect(link).toHaveCount(0);
  await tool.getByRole("button", { name: "Apply settings" }).click();
  await expect(tool.getByText("Transparent PNG · 24 × 24")).toBeVisible();
  await tool
    .getByLabel("Choose a product photo")
    .setInputFiles({
      name: "invalid.png",
      mimeType: "image/png",
      buffer: Buffer.from("not an image"),
    });
  await expect(tool.getByRole("alert")).toContainText("Choose a valid still");
  await expect(link).toHaveCount(0);
  expect(remote).toEqual([]);
});

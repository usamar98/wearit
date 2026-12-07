import { priceSummary, type Look } from "@/lib/wardrobe/rules";
function line(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
) {
  let value = text;
  while (
    value.length &&
    ctx.measureText(value + (value === text ? "" : "…")).width > width
  )
    value = value.slice(0, -1);
  ctx.fillText(value + (value === text ? "" : "…"), x, y);
}
export async function exportCard(look: Look, format: "square" | "story") {
  if (!look.resultId) throw new Error("Select a fitting to export.");
  const response = await fetch("/api/try-on/" + look.resultId + "?media=after");
  if (!response.ok) throw new Error("The fitting image is unavailable.");
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = format === "story" ? 1920 : 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser could not create the card.");
    const h = canvas.height;
    ctx.fillStyle = "#f8f7f4";
    ctx.fillRect(0, 0, 1080, h);
    ctx.fillStyle = "#171717";
    ctx.font = "italic 50px Georgia";
    ctx.fillText("WearBrief", 54, 75);
    const items = look.products;
    const footer = Math.min(410, 193 + Math.min(items.length, 5) * 32);
    const photoHeight = h - 112 - footer;
    const ratio = Math.min(972 / bitmap.width, photoHeight / bitmap.height);
    ctx.drawImage(
      bitmap,
      (1080 - bitmap.width * ratio) / 2,
      104 + (photoHeight - bitmap.height * ratio) / 2,
      bitmap.width * ratio,
      bitmap.height * ratio,
    );
    let y = h - footer + 65;
    ctx.font = "58px Georgia";
    line(ctx, look.name, 54, y, 972);
    y += 46;
    ctx.font = "24px Arial";
    for (const p of items.slice(0, 5)) {
      line(
        ctx,
        p.title +
          (p.priceCents != null && p.currency
            ? "  ·  " + priceSummary([p])
            : ""),
        54,
        y,
        970,
      );
      y += 32;
    }
    if (items.length > 5) {
      ctx.fillText("+" + (items.length - 5) + " more items", 54, y);
      y += 30;
    }
    const total = priceSummary(items);
    if (total) {
      ctx.font = "bold 25px Arial";
      ctx.fillText("Product total  " + total, 54, y + 4);
    }
    ctx.fillStyle = "#782f40";
    ctx.font = "22px Arial";
    ctx.fillText(
      "Create your own  ·  " + window.location.host + "/try-on",
      54,
      h - 33,
    );
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) =>
          value
            ? resolve(value)
            : reject(new Error("Could not export this card.")),
        "image/png",
      ),
    );
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "WearBrief-" + format + ".png";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } finally {
    bitmap.close();
  }
}

import type { Stage } from "konva/lib/Stage";
import { assetUrl, formats, templates, type Design } from "./content";

async function loadImage(url: string) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  return image;
}
export type PhotoCache = Map<string, Promise<HTMLImageElement>>;
function cachedPhoto(url: string, cache?: PhotoCache) {
  if (!cache) return loadImage(url);
  const existing = cache.get(url);
  if (existing) return existing;
  if (cache.size >= 8) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  const image = loadImage(url).catch((error) => {
    if (cache.get(url) === image) cache.delete(url);
    throw error;
  });
  cache.set(url, image);
  return image;
}
export async function renderCard(
  host: HTMLDivElement,
  design: Design,
  index: number,
  workspace: string,
  cache?: PhotoCache,
  previewWidth?: number,
): Promise<Stage> {
  const { default: K } = await import("konva");
  const card = design.cards[index];
  const [w, h] = formats[design.format],
    [, , style, , , share, reverse] = templates[design.template];
  const photoUrl = card.photo ? assetUrl(workspace, card.photo) : "";
  const [photo, logo] = await Promise.all([
    photoUrl ? cachedPhoto(photoUrl, cache) : null,
    design.logo ? cachedPhoto(assetUrl(workspace, design.logo), cache) : null,
    document.fonts.ready,
  ]);
  const fontFamily = (name: string) => {
    const variable =
      name === "DM Sans"
        ? "--wearit-sans"
        : name === "Instrument Serif"
          ? "--wearit-serif"
          : null;
    return variable
      ? getComputedStyle(document.documentElement)
          .getPropertyValue(variable)
          .trim() || name
      : name;
  };
  const scale = previewWidth ? Math.min(1, previewWidth / w) : 1;
  const stage = new K.Stage({ container: host, width: w * scale, height: h * scale, scaleX: scale, scaleY: scale });
  const layer = new K.Layer({ listening: false });
  stage.add(layer);
  const margin = Math.round(w * 0.055),
    split = style === "split" && w / h >= 0.8;
  const ph =
    split || style === "overlay" || style === "label"
      ? h
      : Math.round(h * share);
  const pw = split ? Math.round(w * share) : w;
  layer.add(new K.Rect({ width: w, height: h, fill: design.background }));
  if (photo) {
    const scale = Math.max(pw / photo.width, ph / photo.height) * card.zoom;
    const cw = pw / scale,
      ch = ph / scale;
    layer.add(
      new K.Image({
        image: photo,
        x: reverse && split ? w - pw : 0,
        y: reverse ? h - ph : 0,
        width: pw,
        height: ph,
        crop: {
          x: (photo.width - cw) * card.x,
          y: (photo.height - ch) * card.y,
          width: cw,
          height: ch,
        },
      }),
    );
  }
  const logoW = w * 0.13 * (design.logoScale ?? 1),
    logoH = h * 0.09 * (design.logoScale ?? 1);
  function addLogo() {
    if (!logo) return;
    const ratio = Math.min(logoW / logo.width, logoH / logo.height);
    const lw = logo.width * ratio,
      lh = logo.height * ratio;
    layer.add(
      new K.Image({
        image: logo,
        width: lw,
        height: lh,
        x: design.logoCorner.endsWith("right") ? w - margin - lw : margin,
        y: design.logoCorner.startsWith("Bottom") ? h - margin - lh : margin,
      }),
    );
  }
  if (!design.logoFront) addLogo();
  const x = split ? (reverse ? 0 : pw) : style === "label" ? margin : 0;
  const inset = style === "label" ? margin : 0;
  const top = split ? 0 : reverse ? inset : h * share;
  const boxW = split ? w - pw : style === "label" ? w - 2 * margin : w;
  const boxH = split ? h : h * (1 - share) - inset;
  layer.add(
    new K.Rect({
      x,
      y: top,
      width: boxW,
      height: boxH,
      fill: design.background,
      opacity: style === "overlay" ? 0.88 : 1,
    }),
  );
  const pad = Math.min(margin, boxH * 0.095);
  const left = x + pad,
    width = boxW - 2 * pad;
  function addText(
    value: string,
    y: number,
    height: number,
    size: number,
    font: string,
    bold = false,
    textWidth = width,
    offset = 0,
  ) {
    if (!value.trim()) return;
    const node = new K.Text({
      text: value,
      width: textWidth,
      x: left + offset,
      y,
      fontFamily: fontFamily(font),
      fontSize: size,
      fill: design.ink,
      align: design.align,
      lineHeight: 1.04,
      fontStyle: bold ? "bold" : "normal",
      wrap: "word",
    });
    while (node.height() > height && node.fontSize() > 11)
      node.fontSize(node.fontSize() - 1);
    layer.add(node);
  }
  addText(
    design.brand.toUpperCase(),
    top + boxH * 0.08,
    boxH * 0.1,
    w * 0.022,
    "DM Sans",
    true,
  );
  addText(
    card.title,
    top + boxH * (card.headlineTop ?? 0.22),
    boxH * 0.31,
    w * 0.085 * design.size,
    design.font,
    false,
    width * (card.headlineWidth ?? 1),
    width * (1 - (card.headlineWidth ?? 1)) * (card.headlineX ?? 0),
  );
  addText(
    [card.caption, card.offer].filter(Boolean).join("  ·  "),
    top + boxH * 0.56,
    boxH * 0.17,
    w * 0.029,
    "DM Sans",
  );
  const buttonW = Math.min(
      width,
      Math.max(w * 0.23, card.cta.length * w * 0.016),
    ),
    buttonH = Math.min(boxH * 0.13, h * 0.06);
  if (card.cta) {
    const bx =
        left +
        (width - buttonW) *
          (card.buttonX ??
            (design.align === "center"
              ? 0.5
              : design.align === "right"
                ? 1
                : 0)),
      by = top + boxH * 0.79;
    layer.add(
      new K.Rect({
        x: bx,
        y: by,
        width: buttonW,
        height: buttonH,
        fill: design.ink,
      }),
    );
    const node = new K.Text({
      x: bx + 6,
      y: by,
      width: buttonW - 12,
      height: buttonH,
      text: card.cta,
      fontFamily: fontFamily("DM Sans"),
      fontStyle: "bold",
      fontSize: Math.min(buttonH * 0.5, w * 0.028),
      align: "center",
      verticalAlign: "middle",
      fill: design.background,
      wrap: "none",
    });
    while (node.getTextWidth() > buttonW - 12 && node.fontSize() > 10)
      node.fontSize(node.fontSize() - 1);
    layer.add(node);
  }
  if (design.logoFront) addLogo();
  layer.draw();
  return stage;
}
export async function cardFile(
  design: Design,
  index: number,
  workspace: string,
  type: "png" | "jpeg",
  cache?: PhotoCache,
) {
  const host = document.createElement("div");
  const stage = await renderCard(host, design, index, workspace, cache);
  try {
    const blob = await stage.toBlob({
      mimeType: "image/" + type,
      quality: 0.94,
      pixelRatio: 1,
    });
    if (!blob) throw new Error("Unable to render this card.");
    return blob;
  } finally {
    stage.destroy();
  }
}
export function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}

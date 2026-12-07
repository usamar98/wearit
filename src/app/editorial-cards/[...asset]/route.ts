import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { cardPath, publicImagePath, publicPages } from "@/lib/seo/registry";
import { brand } from "@/lib/site";

const assets = new Map(
  [...publicPages].flatMap(([path, page]) =>
    (["social", "pin"] as const).map(
      (format) =>
        [
          cardPath(path, format).slice("/editorial-cards/".length),
          { page, format, path },
        ] as const,
    ),
  ),
);
export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return [...assets.keys()].map((key) => ({ asset: key.split("/") }));
}
const escape = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function wrap(title: string, max: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of title.split(/\s+/)) {
    if (line && (line + " " + word).length > max) {
      lines.push(line);
      line = word;
    } else line = line ? line + " " + word : word;
  }
  return [...lines, line];
}
export async function GET(
  _: Request,
  { params }: { params: Promise<{ asset: string[] }> },
) {
  const spec = assets.get((await params).asset.join("/"));
  if (!spec) return new Response(null, { status: 404 });
  const vertical = spec.format === "pin",
    width = vertical ? 1000 : 1200,
    height = vertical ? 1500 : 630;
  const rows = wrap(spec.page.title, vertical ? 27 : 37);
  const size = vertical ? 60 : 51;
  const panel = 105 + rows.length * (size + 5),
    boundary = height - panel;
  const photo = await sharp(
    await readFile(
      join(process.cwd(), "public", publicImagePath(spec.path, spec.page.image)),
    ),
  )
    .resize(width, boundary, { fit: "cover", position: vertical ? "centre" : "north" })
    .jpeg()
    .toBuffer();
  const caption = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      width +
      '" height="' +
      panel +
      `"><rect width="100%" height="100%" fill="#f8f7f4"/><text x="52" y="53" font-family="Georgia,serif" font-style="italic" font-size="31" fill="#742e40">${escape(brand)}.</text>` +
      rows
        .map(
          (line, i) =>
            '<text x="52" y="' +
            (115 + i * (size + 5)) +
            '" font-family="Georgia,serif" font-size="' +
            size +
            '" fill="#211f1d">' +
            escape(line) +
            "</text>",
        )
        .join("") +
      "</svg>",
  );
  const bytes = await sharp({
    create: { width, height, channels: 3, background: "#f8f7f4" },
  })
    .composite([
      { input: photo, top: 0, left: 0 },
      { input: caption, top: boundary, left: 0 },
    ])
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

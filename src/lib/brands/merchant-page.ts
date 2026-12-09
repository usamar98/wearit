import { parse, type DefaultTreeAdapterTypes } from "parse5";

type Node = DefaultTreeAdapterTypes.Node;
type ObjectValue = Record<string, unknown>;

function object(value: unknown): value is ObjectValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function productIn(schema: unknown): ObjectValue | undefined {
  const pending: unknown[] = [schema];
  while (pending.length) {
    const item = pending.pop();
    if (Array.isArray(item)) {
      for (let i = item.length - 1; i >= 0; i--) pending.push(item[i]);
    } else if (object(item)) {
      const types = Array.isArray(item["@type"]) ? item["@type"] : [item["@type"]];
      if (types.some(type => typeof type === "string" && /(?:^|[/#])Product(?:Group)?$/i.test(type))) return item;
      if (item["@graph"]) pending.push(item["@graph"]);
      if (item.mainEntity) pending.push(item.mainEntity);
    }
  }
}

function photoUrl(value: unknown): string {
  const items = Array.isArray(value) ? value : [value];
  for (const item of items) {
    const url = object(item) ? item.contentUrl || item.url : item;
    if (typeof url === "string" && url.trim()) return url.trim();
  }
  return "";
}

export function merchantProductMetadata(html: string, page: URL) {
  const pending: Node[] = [parse(html)];
  const meta = new Map<string, string>();
  let structured: ObjectValue | undefined;
  let documentTitle = "";
  while (pending.length) {
    const node = pending.pop()!;
    if ("tagName" in node) {
      const attr = (name: string) => node.attrs.find(value => value.name === name)?.value || "";
      if (node.tagName === "meta") {
        const property = (attr("property") || attr("name")).toLowerCase();
        if (!meta.has(property) && attr("content")) meta.set(property, attr("content"));
      }
      if (node.tagName === "title" || (node.tagName === "script" && !structured && attr("type").toLowerCase().trim() === "application/ld+json")) {
        const text = node.childNodes.map(child => "value" in child ? child.value : "").join("");
        if (node.tagName === "title") documentTitle = text;
        else {
          try { structured = productIn(JSON.parse(text)); }
          catch { /* Other JSON-LD blocks or Open Graph tags may still identify the product. */ }
        }
      }
    }
    if ("childNodes" in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) pending.push(node.childNodes[i]);
    }
  }
  const productPage = structured || /^(?:og:)?product(?:[.:]|$)/i.test(meta.get("og:type") || "")
    || /\/(?:products?|p|dp)\/[^/]+/i.test(page.pathname);
  const name = (typeof structured?.name === "string" && structured.name.trim()) || meta.get("og:title") || documentTitle;
  const image = photoUrl(structured?.image) || meta.get("og:image:secure_url") || meta.get("og:image") || meta.get("twitter:image");
  if (!productPage || !name.trim() || !image) return null;
  try {
    return { name: name.replace(/\s+/g, " ").trim().slice(0, 160), image: new URL(image, page) };
  } catch { return null; }
}

import { Resolver } from "node:dns/promises";
import { get } from "node:https";
import { BlockList, isIPv4 } from "node:net";
import type { IncomingMessage } from "node:http";
import { merchantProductMetadata } from "./merchant-page";

const blocked = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 3], ["168.63.129.16", 32],
] as const) blocked.addSubnet(network, prefix, "ipv4");

export function publicMerchantAddress(address: string) {
  return isIPv4(address) && !blocked.check(address, "ipv4");
}

export class MerchantImportError extends Error {}

export function merchantUrl(input: string | URL, base?: URL) {
  let url: URL;
  try { url = new URL(input, base); }
  catch { throw new MerchantImportError("Enter a public HTTPS product link."); }
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.href.length > 3000 ||
      !/^(?:[a-z0-9-]+\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i.test(url.hostname) ||
      /\.(?:local|localhost|lan|internal|onion|invalid|test|arpa)$/i.test(url.hostname))
    throw new MerchantImportError("Enter a public HTTPS product link from your store.");
  url.hash = "";
  return url;
}

async function resolveHost(host: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const resolver = new Resolver({ timeout: 2500, tries: 1 });
  const cancel = () => resolver.cancel();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    return await resolver.resolve4(host);
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

function connect(url: URL, address: string, accept: string, signal: AbortSignal) {
  // Connect to the validated address directly. Host and TLS still identify the merchant.
  return new Promise<IncomingMessage>((resolve, reject) => {
    const req = get({
      hostname: address, servername: url.hostname, agent: false, signal,
      path: url.pathname + url.search,
      headers: { Host: url.host, Accept: accept, "Accept-Encoding": "identity", "User-Agent": "WearBrief-Product-Import/1.0" },
    }, resolve);
    req.once("error", reject);
  });
}

type MediaKind = "page" | "image";
const permittedTypes = {
  page: ["text/html", "application/xhtml+xml"],
  image: ["image/jpeg", "image/png", "image/webp"],
};

export async function readMerchantResource(start: URL, kind: MediaKind, signal: AbortSignal, transport = { resolveHost, connect }) {
  let url = merchantUrl(start);
  const maxBytes = kind === "page" ? 2 * 1024 * 1024 : 6 * 1024 * 1024;
  for (let hops = 0; hops <= 3; hops++) {
    const addresses = await transport.resolveHost(url.hostname, signal);
    if (!addresses.length || !addresses.every(publicMerchantAddress))
      throw new MerchantImportError("This store address is unavailable for import.");
    const response = await transport.connect(url, addresses[0], permittedTypes[kind].join(", "), signal);
    try {
      const code = response.statusCode || 0;
      if ([301, 302, 303, 307, 308].includes(code) && response.headers.location) {
        url = merchantUrl(response.headers.location, url);
        continue;
      }
      const mime = (response.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      if (code !== 200 || !permittedTypes[kind].includes(mime) ||
          (response.headers["content-encoding"] || "identity") !== "identity")
        throw new MerchantImportError(kind === "page" ? "The store did not provide a readable product page. Upload a photo instead." :
          "This product photo is unavailable. Upload a JPG, PNG or WebP instead.");
      if (Number(response.headers["content-length"]) > maxBytes)
        throw new MerchantImportError("The store file is too large. Upload your product photo instead.");
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of response) {
        size += chunk.length;
        if (size > maxBytes) throw new MerchantImportError("The store file is too large. Upload your product photo instead.");
        chunks.push(chunk);
      }
      return { bytes: Buffer.concat(chunks), url };
    } finally {
      response.destroy();
    }
  }
  throw new MerchantImportError("The product link redirects too many times. Use its final URL or upload a photo.");
}

export async function importMerchantPage(input: string, read = readMerchantResource) {
  const signal = AbortSignal.timeout(16_000);
  try {
    const page = await read(merchantUrl(input), "page", signal);
    const details = merchantProductMetadata(page.bytes.toString("utf8"), page.url);
    if (!details) throw new MerchantImportError("We could not find a product name and photo on that page. Upload your product photo instead.");
    const image = await read(merchantUrl(details.image), "image", signal);
    return { name: details.name, bytes: image.bytes };
  } catch (error) {
    if (error instanceof MerchantImportError) throw error;
    throw new MerchantImportError("The store could not be reached. Try again or upload your product photo.");
  }
}

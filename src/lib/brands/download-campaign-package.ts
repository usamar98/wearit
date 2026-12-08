import { assetUrl } from "./content";
import type { CampaignPackage } from "./campaign-package";

function fileStem(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "campaign";
}

function mediaPath(asset: CampaignPackage["assets"][number]) {
  const extensions: Record<string, string> = {
    "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png", "video/mp4": "mp4",
  };
  const extension = extensions[asset.mime];
  if (!extension) throw new Error("Unknown file format for " + asset.name + ".");
  const folder = asset.kind === "logo" ? "brand" : asset.kind === "video" ? "videos" : "photographs";
  return folder + "/" + fileStem(asset.name) + "-" + asset.id + "." + extension;
}

export async function downloadCampaignPackage(workspace: string, campaign: string) {
  const url = "/api/brands/campaign-package?" + new URLSearchParams({ workspace, campaign });
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error((await response.json()).error || "Campaign export is unavailable.");
  const tag = response.headers.get("x-campaign-revision");
  if (!tag) throw new Error("Could not verify the campaign revision.");
  const record: CampaignPackage = await response.json();
  const [{ Zip, ZipPassThrough, strToU8 }, { cardFile, download }] = await Promise.all([
    import("fflate"), import("./canvas"),
  ]);
  const parts: ArrayBuffer[] = [];
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    parts.push(new Uint8Array(chunk).buffer);
  });
  function addFile(path: string, bytes: Uint8Array) {
    const file = new ZipPassThrough(path);
    zip.add(file);
    file.push(bytes, true);
  }

  try {
    const manifest: Record<string, string> = {};
    for (const asset of record.assets) {
      const path = mediaPath(asset);
      const media = await fetch(assetUrl(workspace, asset.id) + "&download=1", { cache: "no-store" });
      if (!media.ok || !media.body) throw new Error("Could not download " + asset.name + ". Please retry.");
      manifest[asset.id] = path;
      const file = new ZipPassThrough(path);
      zip.add(file);
      const reader = media.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        file.push(value);
      }
      file.push(new Uint8Array(), true);
    }
    const copy = [record.name];
    for (const asset of record.assets) {
      if (asset.kind === "video" && typeof asset.metadata?.script === "string") {
        copy.push(asset.name + " · Submitted script\n" + asset.metadata.script);
      }
    }
    const captions: string[] = [];
    for (const { kind, design, revision } of record.designs) {
      const folder = kind === "carousel" ? "carousel" : "image-ad";
      const label = kind === "carousel" ? "Carousel" : "Image ad";
      addFile(folder + "/design.json", strToU8(JSON.stringify({ revision, design }, null, 2)));
      copy.push(label, design.copy);
      for (const [index, card] of design.cards.entries()) {
        const png = await cardFile(design, index, workspace, "png");
        addFile(folder + "/card-" + (index + 1) + ".png", new Uint8Array(await png.arrayBuffer()));
        const caption = [card.title, card.caption, card.offer, card.cta].filter(Boolean).join("\n");
        captions.push(label + " · Card " + (index + 1) + "\n" + caption);
        copy.push(caption);
      }
      copy.push(design.hooks, design.script, design.variations);
    }
    copy.push(record.brief.offer, record.brief.cta, ...(record.brief.experiments ?? []));
    if (captions.length) addFile("captions.txt", strToU8(captions.join("\n\n")));
    addFile("advertising-copy.txt", strToU8(copy.filter(Boolean).join("\n\n")));
    addFile("campaign-brief.json", strToU8(JSON.stringify({ name: record.name, ...record.brief }, null, 2)));
    addFile("asset-files.json", strToU8(JSON.stringify(manifest, null, 2)));
    const current = await fetch(url, { cache: "no-store", headers: { "If-Match": tag } });
    if (!current.ok) throw new Error((await current.json()).error || "Campaign approval changed. Please retry.");
    zip.end();
    download(new Blob(parts, { type: "application/zip" }), fileStem(record.name) + "-campaign.zip");
  } finally {
    zip.terminate();
  }
}

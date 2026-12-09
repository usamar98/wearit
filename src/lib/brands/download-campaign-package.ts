import { assetUrl, formats } from "./content";
import { campaignPlacementCsv, campaignReviewPage, type ReviewFile } from "./campaign-review";
import type { CampaignPackage } from "./campaign-package";
import type { PhotoCache } from "./canvas";
import { recordCampaignExport } from "./record-campaign-export";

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

export async function downloadCampaignPackage(workspace: string, campaign: string, pack?: { photo: string; video: string }) {
  const url = "/api/brands/campaign-package?" + new URLSearchParams({
    workspace, campaign, ...(pack && { pack: "complete", ...pack }),
  });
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
    const review: ReviewFile[] = [];
    const photos: PhotoCache = new Map();
    for (const asset of record.assets) {
      const path = mediaPath(asset);
      const media = await fetch(assetUrl(workspace, asset.id) + "&download=1", { cache: "no-store" });
      if (!media.ok || !media.body) throw new Error("Could not download " + asset.name + ". Please retry.");
      manifest[asset.id] = path;
      if (asset.kind !== "logo") review.push({ path, name: asset.name });
      const file = new ZipPassThrough(path);
      zip.add(file);
      const reader = media.body.getReader();
      let bytes = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        file.push(value);
      }
      if (!bytes) throw new Error(asset.name + " is empty. Please check the campaign file and retry.");
      file.push(new Uint8Array(), true);
    }
    const copy = [record.name];
    for (const asset of record.assets) {
      if (asset.kind === "video" && typeof asset.metadata?.script === "string") {
        copy.push(asset.name + " · Submitted script\n" + asset.metadata.script);
      }
    }
    const captions: string[] = [];
    if (record.planner?.approvedAt) {
      const plan = record.planner;
      addFile("campaign-plan.json", strToU8(JSON.stringify(plan, null, 2)));
      addFile("research-sources.json", strToU8(JSON.stringify(plan.evidence, null, 2)));
      copy.push("Approved headlines", ...plan.creative.headlines, "Approved hooks", ...plan.creative.hooks, "Video concepts", ...plan.creative.video);
      captions.push(...plan.creative.captions);
    }
    for (const { kind, design, revision, variant=1, label: variantLabel } of record.designs) {
      const prefix = kind === "carousel" ? "carousel" : "image-ad";
      const label = variantLabel || (kind === "carousel" ? "Carousel" : "Image ad");
      const folder = pack || variant===1 ? prefix : prefix+"-"+variant+"-"+fileStem(label);
      addFile(folder + "/design.json", strToU8(JSON.stringify({ revision, variant, label, design }, null, 2)));
      copy.push(label, design.copy);
      for (const [index, card] of design.cards.entries()) {
        const png = await cardFile(design, index, workspace, "png", photos);
        const path = folder + "/card-" + (index + 1) + ".png";
        addFile(path, new Uint8Array(await png.arrayBuffer()));
        const caption = [card.title, card.caption, card.offer, card.cta].filter(Boolean).join("\n");
        const [width, height] = formats[design.format];
        review.push({ path, name: label + (kind === "carousel" ? " · " + (index + 1) : ""), placement: design.format, width, height, caption });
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
    addFile("index.html", strToU8(campaignReviewPage(record.name, review, record.planner?.creative.headlines ?? [], record.planner?.creative.captions ?? [])));
    addFile("placements.csv", strToU8(campaignPlacementCsv(record.planner?.inputs.platforms ?? [record.brief.platform], review)));
    const current = await fetch(url, { cache: "no-store", headers: { "If-Match": tag } });
    if (!current.ok) throw new Error((await current.json()).error || "Campaign approval changed. Please retry.");
    zip.end();
    download(new Blob(parts, { type: "application/zip" }), fileStem(record.name) + "-campaign.zip");
    await recordCampaignExport(workspace,campaign,tag);
  } finally {
    zip.terminate();
  }
}

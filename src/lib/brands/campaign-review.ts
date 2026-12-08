export type ReviewFile = {
  path: string;
  name: string;
  placement?: string;
  caption?: string;
  width?: number;
  height?: number;
};

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

// All media comes from the approved export. Keep the portable page usable offline.
export function campaignReviewPage(name: string, files: ReviewFile[], headlines: string[], captions: string[]) {
  const media = files.map(file => {
    if (!/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\.(png|jpg|webp|mp4)$/.test(file.path)) throw Error("Invalid campaign media path.");
    const title = escapeHtml(file.name);
    const visual = file.path.endsWith(".mp4")
      ? `<video controls playsinline preload="metadata" aria-label="${title}" src="${file.path}"></video>`
      : `<img loading="lazy" alt="${title}" src="${file.path}">`;
    const format = [file.placement, file.width && file.height ? `${file.width} × ${file.height}` : null].filter(Boolean).join(" · ");
    return `<figure>${visual}<figcaption><strong>${title}</strong>${format ? "<p>" + escapeHtml(format) + "</p>" : ""}${file.caption ? "<p>" + escapeHtml(file.caption) + "</p>" : ""}</figcaption></figure>`;
  }).join("\n");
  function copyList(title: string, values: string[]) {
    return values.length ? `<section><h2>${title}</h2><ul>${values.map(value => "<li>" + escapeHtml(value) + "</li>").join("")}</ul></section>` : "";
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self' file:; media-src 'self' file:; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><title>${escapeHtml(name)} | WearBrief</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f4f1eb;color:#22211d;font:16px/1.55 system-ui,sans-serif}main{max-width:1100px;margin:auto;padding:clamp(1rem,5vw,4rem)}header{border-bottom:1px solid #bdb8ae;margin-bottom:2rem}header p{margin:0}h1,h2{font-family:Georgia,serif;font-weight:400}h1{font-size:clamp(2rem,5vw,4rem);line-height:1.05;overflow-wrap:anywhere}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:1.25rem}figure{margin:0;min-width:0;background:#fff}img,video{display:block;width:100%;height:auto;max-height:450px;object-fit:contain}figcaption{padding:1rem;overflow-wrap:anywhere}figcaption p{margin:.4rem 0;white-space:pre-wrap}section{margin-top:2rem}li{margin:.5rem 0}</style></head>
<body><main><header><p>WearBrief · Campaign review</p><h1>${escapeHtml(name)}</h1></header>${media ? "<article>" + media + "</article>" : ""}
${copyList("Approved headlines", headlines)}${copyList("Approved captions", captions)}</main></body></html>`;
}

export function campaignPlacementCsv(platforms: string[], files: ReviewFile[]) {
  function cell(value: string | number | undefined) {
    const text = String(value ?? "");
    const safe = /^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }
  const rows = files.map(file => [platforms.join(", "), file.placement, file.width, file.height, file.name, file.path]);
  return [["Planned channels", "Creative format", "Width (px)", "Height (px)", "Creative", "File"], ...rows]
    .map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

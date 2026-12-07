import { readFile, writeFile } from "node:fs/promises";
const phase = process.argv[2];
if (!["before", "after"].includes(phase))
  throw new Error("Choose before or after.");
const profiles = [];
for (const profile of ["mobile", "desktop"]) {
  const report = JSON.parse(
    await readFile(
      "test-results/merchant-lh-" + phase + "-" + profile + ".json",
      "utf8",
    ),
  );
  const a = report.audits;
  const failed = (category) =>
    report.categories[category].auditRefs
      .filter((ref) => a[ref.id]?.score === 0 && ref.weight > 0)
      .map((ref) => ({
        audit: ref.id,
        title: a[ref.id].title,
        selectors: (a[ref.id].details?.items || [])
          .map((e) => e.node?.selector)
          .filter(Boolean)
          .slice(0, 6),
      }));
  profiles.push({
    profile,
    tool: report.lighthouseVersion,
    date: report.fetchTime,
    url: report.finalDisplayedUrl,
    environment: {
      emulatedFormFactor: report.configSettings.formFactor,
      throttling: report.configSettings.throttling,
      method: report.configSettings.throttlingMethod,
    },
    scores: Object.fromEntries(
      Object.entries(report.categories).map(([k, v]) => [
        k,
        Math.round(100 * v.score),
      ]),
    ),
    lcpMs: Math.round(a["largest-contentful-paint"].numericValue),
    fcpMs: Math.round(a["first-contentful-paint"].numericValue),
    cls: +a["cumulative-layout-shift"].numericValue.toFixed(4),
    tbtMs: Math.round(a["total-blocking-time"].numericValue),
    accessibilityFindings: failed("accessibility"),
    seoFindings: failed("seo"),
    bestPracticesFindings: failed("best-practices"),
    runtime: report.runtimeError || null,
  });
}
await writeFile(
  "docs/audit-evidence/" + phase + "/lighthouse.json",
  JSON.stringify(profiles, null, 2) + "\n",
);
console.log(
  JSON.stringify(
    profiles.map((p) => ({
      profile: p.profile,
      scores: p.scores,
      lcp: p.lcpMs,
      tbt: p.tbtMs,
      cls: p.cls,
      a11y: p.accessibilityFindings,
      seo: p.seoFindings,
    })),
  ),
);

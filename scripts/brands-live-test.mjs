// Invoke manually on a local instance only after approving paid provider spend.
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
async function main() {
  if (
    process.env.ENABLE_LIVE_GENERATION_TESTS !== "true" ||
    !process.argv.includes("--approve-one-image")
  )
    throw new Error(
      "Paid generation is disabled. Explicit approval and test mode are required.",
    );
  const target = new URL(
    process.env.BRAND_TEST_LOCAL_URL || "http://127.0.0.1:3000",
  );
  if (
    target.protocol !== "http:" ||
    !["127.0.0.1", "localhost"].includes(target.hostname) ||
    target.username ||
    target.password
  )
    throw new Error("Set a loopback HTTP test URL.");
  const workspace = process.env.BRAND_TEST_WORKSPACE_ID,
    product = process.env.BRAND_TEST_PRODUCT_ID,
    cookie = process.env.BRAND_TEST_SESSION_COOKIE,
    key = process.env.BRAND_TEST_REQUEST_KEY;
  if (
    !workspace ||
    !product ||
    !cookie ||
    !key ||
    !/^[0-9a-f-]{36}$/i.test(key)
  )
    throw new Error(
      "Set the test workspace, approved product, authenticated local session cookie and a stable UUID for the request key.",
    );
  const call = async (url, body) => {
    const res = await fetch(new URL(url, target.origin), {
      method: body ? "POST" : "GET",
      headers: {
        Cookie: cookie,
        Origin: target.origin,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(65000),
    });
    const result = await res.json();
    if (!res.ok)
      throw new Error(
        "Application rejected the test with HTTP " +
          res.status +
          ". Inspect the workspace history before retrying.",
      );
    return result;
  };
  const info = await call(
    "/api/brands/generate?workspace=" + encodeURIComponent(workspace),
  );
  if (
    !info.testBudget?.testing ||
    !(info.testBudget.ceiling > 0 && info.testBudget.ceiling <= 3)
  )
    throw new Error(
      "The server must enforce the cumulative live-test ceiling of at most USD 3.",
    );
  const quote = info.quotes.find((q) => q.key === "standard" && q.enabled);
  if (!quote || quote.estimatedUsd > 0.05 || quote.credits !== 1)
    throw new Error(
      "Standard one-image quote is unavailable or exceeds this test allowance.",
    );
  const { job } = await call("/api/brands/generate", {
    workspaceId: workspace,
    productId: product,
    requestKey: key,
    model: "standard",
    rightsConfirmed: true,
    confirmCredits: quote.credits,
    confirmUsd: quote.estimatedUsd,
  });
  console.log("Single test request recorded. Job " + job.id);
  for (let i = 0; i < 30; i++) {
    await delay(10000);
    const r = await call("/api/brands/generate", {
      action: "refresh",
      workspaceId: workspace,
      jobId: job.id,
    });
    if (r.job.state === "completed") {
      console.log(
        "Completed. Review and approve the private result in the studio.",
      );
      return;
    }
    if (["failed", "requires_reconciliation"].includes(r.job.state))
      throw new Error(
        "Job " +
          r.job.state +
          ". Review the provider record before any further submission.",
      );
  }
  throw new Error(
    "Still pending. Follow this job in the studio. No additional request was submitted.",
  );
}
if (process.argv.includes("--new-request-key")) console.log(randomUUID());
else
  main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });

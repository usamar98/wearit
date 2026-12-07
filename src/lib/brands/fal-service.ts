import "server-only";
import { randomUUID } from "node:crypto";
import { adminDb, PlatformError } from "@/lib/platform/server";
import { limitBrandWrite, requireBrandWorkspace } from "./server";
import {
  readBrandJob,
  readBrandWallet,
  reserveBrandJob,
  settleBrandJob,
  submittedBrandJob,
  type BrandJob,
} from "./credits";
import {
  modelKeys,
  type GenerationInput,
  type ModelKey,
  type PublicJob,
} from "./fal-contract";
import {
  models,
  providerInput,
  studioQuotes,
  submissionIssue,
} from "./fal-registry";
import {
  acceptedId,
  FalSubmissionDenied,
  importFalMedia,
  queueClient,
} from "./fal-transport";

type Context = Awaited<ReturnType<typeof requireBrandWorkspace>>;
const databaseError = () =>
  new PlatformError(503, "Generation history is temporarily unavailable.");
const BUCKET = "brand-media";
function jobModel(job: BrandJob) {
  const model = job.payload.model as ModelKey;
  if (
    job.provider !== "fal" ||
    job.kind !== "generation" ||
    !modelKeys.includes(model) ||
    model === "concept"
  )
    throw new PlatformError(404, "Generation unavailable.");
  return model;
}
export function presentJob(job: BrandJob): PublicJob {
  const model = jobModel(job);
  return {
    id: job.id,
    productId: typeof job.payload.productId === "string" ? job.payload.productId : undefined,
    campaignId: typeof job.payload.campaignId === "string" ? job.payload.campaignId : undefined,
    state: job.state,
    title: String(job.payload.title ?? "Product generation"),
    model: models[model].label,
    video: models[model].kind === "video",
    createdAt: job.created_at,
    sourceId:
      typeof job.payload.sourceId === "string" ? job.payload.sourceId : null,
    assetId:
      typeof job.result?.assetId === "string" ? job.result.assetId : null,
    statusDetail:
      typeof job.result?.message === "string" ? job.result.message : null,
  };
}
export async function studioInfo(context: Context, campaignId?: string) {
  const query = context.db.from("brand_jobs").select("*")
    .eq("workspace_id", context.workspace.id).eq("provider", "fal").eq("kind", "generation");
  const [history, wallet] = await Promise.all([
    (campaignId ? query.contains("payload", { campaignId }) : query)
      .order("created_at", { ascending: false })
      .limit(40),
    readBrandWallet(context.workspace.id, context.user),
  ]);
  const { data, error } = history;
  if (error) throw databaseError();
  const jobs = ((data ?? []) as BrandJob[]).map(presentJob);
  const assetIds = jobs.flatMap((j) => (j.assetId ? [j.assetId] : []));
  if (assetIds.length) {
    const result = await context.db
      .from("brand_assets")
      .select("id,approved,fidelity_review")
      .eq("workspace_id", context.workspace.id)
      .in("id", assetIds);
    if (result.error) throw databaseError();
    const byId = new Map(result.data.map((a) => [a.id, a]));
    for (const job of jobs) {
      const asset = byId.get(job.assetId);
      if (asset) {
        job.approved = asset.approved;
        job.review = asset.fidelity_review;
      }
    }
  }
  return {
    quotes: studioQuotes(process.env).map((quote) => {
      if (!quote.enabled) return quote;
      const reason =
        context.role === "viewer"
          ? "Editing access is required to generate."
          : !wallet.plan
            ? "Choose a business package to generate."
            : quote.minimumPlan === "pro" && wallet.plan === "starter"
              ? "This model requires Brand Pro or Max."
              : !wallet.complimentary && quote.credits != null && quote.credits > wallet.generation
                ? "This model needs more generation credits than this workspace has."
                : null;
      return reason ? { ...quote, enabled: false, reason } : quote;
    }),
    generationCredits: wallet.generation,
    complimentary: wallet.complimentary,
    jobs,
  };
}
async function reference(
  context: Context,
  assetId: string | undefined | null,
  kind: "product" | "model" | "still",
) {
  if (!assetId) throw new PlatformError(400, "Add a source photograph first.");
  const workspace = context.workspace.id;
  const { data, error } = await context.db
    .from("brand_assets")
    .select("id,kind,approved,storage_path,mime,metadata")
    .eq("workspace_id", workspace)
    .eq("id", assetId)
    .maybeSingle();
  if (error) throw databaseError();
  if (
    !data ||
    !data.storage_path.startsWith(workspace + "/") ||
    !["image/jpeg", "image/png", "image/webp"].includes(data.mime)
  )
    throw new PlatformError(400, "Choose a private workspace photograph.");
  const valid =
    kind === "still"
      ? data.approved && ["product", "image", "design"].includes(data.kind)
      : kind === "model"
        ? data.kind === "model" ||
          (data.kind === "image" &&
            data.approved &&
            data.metadata?.modelProfile &&
            data.metadata?.syntheticModel === true)
        : data.kind === kind;
  if (!valid)
    throw new PlatformError(
      400,
      kind === "still"
        ? "Choose an approved product still."
        : "Choose a matching workspace reference.",
    );
  const signed = await context.db.storage
    .from(BUCKET)
    .createSignedUrl(data.storage_path, 3600);
  if (signed.error || !signed.data?.signedUrl)
    throw new PlatformError(
      503,
      "Source photograph is temporarily unavailable.",
    );
  return {
    id: data.id as string,
    url: signed.data.signedUrl,
    metadata: data.metadata as Record<string, unknown> | null,
  };
}

export async function submitGeneration(
  context: Context,
  input: GenerationInput,
) {
  if (!["owner", "editor"].includes(context.role))
    throw new PlatformError(403, "Editing access is required.");
  await limitBrandWrite(context.db, context.workspace.id, context.user.id);
  const quote = studioQuotes(process.env).find(
    (item) => item.key === input.model,
  )!;
  const issue = submissionIssue(input, quote);
  if (issue || !quote.credits)
    throw new PlatformError(
      quote.enabled ? 400 : 503,
      issue ?? "Generation pricing unavailable.",
    );
  const product = await context.db
    .from("brand_products")
    .select("id,name,category,asset_id")
    .eq("workspace_id", context.workspace.id)
    .eq("id", input.productId)
    .maybeSingle();
  if (product.error) throw databaseError();
  if (!product.data) throw new PlatformError(404, "Product unavailable.");
  if (input.campaignId) {
    const campaign = await context.db
      .from("brand_campaigns")
      .select("id")
      .eq("workspace_id", context.workspace.id)
      .eq("product_id", input.productId)
      .eq("id", input.campaignId)
      .maybeSingle();
    if (campaign.error) throw databaseError();
    if (!campaign.data)
      throw new PlatformError(400, "Choose a campaign for this product.");
  }
  const video = quote.mode === "video";
  if (input.batch) {
    if (
      video ||
      input.campaignId ||
      !input.batch.productIds.includes(input.productId)
    )
      throw new PlatformError(
        400,
        "Choose one of the batch products in the photography studio.",
      );
    const wallet = await readBrandWallet(context.workspace.id, context.user);
    if (wallet.plan !== "max")
      throw new PlatformError(
        402,
        "A Brand Max package is required for batch photography.",
      );
    const owned = await context.db
      .from("brand_products")
      .select("id")
      .eq("workspace_id", context.workspace.id)
      .in("id", input.batch.productIds)
      .not("asset_id", "is", null);
    if (owned.error) throw databaseError();
    if (owned.data.length !== input.batch.productIds.length)
      throw new PlatformError(
        400,
        "Every batch product needs a workspace photograph.",
      );
    const batches = context.db.from("brand_photo_batches");
    const inserted = await batches.upsert(
      {
        id: input.batch.id,
        workspace_id: context.workspace.id,
        user_id: context.user.id,
        product_ids: input.batch.productIds,
      },
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (inserted.error) throw databaseError();
    const saved = await batches
      .select("product_ids")
      .eq("workspace_id", context.workspace.id)
      .eq("user_id", context.user.id)
      .eq("id", input.batch.id)
      .maybeSingle();
    if (saved.error) throw databaseError();
    if (
      JSON.stringify(saved.data?.product_ids) !==
      JSON.stringify(input.batch.productIds)
    )
      throw new PlatformError(
        409,
        "The batch changed. Start a new batch to choose different products.",
      );
  }
  const source = await reference(
    context,
    video ? input.sourceAssetId : product.data.asset_id,
    video ? "still" : "product",
  );
  if (
    video &&
    ((source.id !== product.data.asset_id && source.metadata?.productId !== input.productId) ||
      (input.campaignId && source.metadata?.campaignId && source.metadata.campaignId !== input.campaignId))
  )
    throw new PlatformError(
      400,
      "Choose an approved image for this product and campaign.",
    );
  const model = input.modelAssetId
    ? await reference(context, input.modelAssetId, "model")
    : null;
  const providerBody = providerInput(
    input,
    product.data,
    source.url,
    model?.url,
  );
  const reservationKey = input.batch
    ? "batch/" + input.batch.id + "/" + input.productId
    : input.requestKey;
  const payload = {
    ...input,
    requestKey: reservationKey,
    title: product.data.name,
    sourceId: source.id,
    endpoint: models[input.model].endpoint,
  };
  const { job, fresh } = await reserveBrandJob({
    workspaceId: context.workspace.id,
    userId: context.user.id,
    key: reservationKey,
    operation: video
      ? "product-video"
      : input.batch
        ? "batch-photography"
        : "product-photography",
    kind: "generation",
    provider: "fal",
    minimumPlan: input.batch ? "max" : quote.minimumPlan,
    credits: quote.credits,
    estimatedUsd: quote.estimatedUsd,
    payload,
  });
  if (!fresh) return presentJob(job);
  let requestId: string;
  try {
    const queue = queueClient(process.env.FAL_KEY!);
    const ack = await queue.submit(models[input.model].endpoint, {
      input: providerBody,
      abortSignal: AbortSignal.timeout(12_000),
      headers: { "X-Fal-Store-IO": "0" },
      tags: { wearit_job: job.id },
      storageSettings: { expiresIn: "1d" },
      startTimeout: 1200,
    });
    requestId = acceptedId(ack.request_id);
  } catch (error) {
    const state =
      error instanceof FalSubmissionDenied
        ? "failed"
        : "requires_reconciliation";
    const result = {
      message:
        state === "failed"
          ? "Provider authorization failed before acceptance. Reserved credits were released."
          : "The provider did not confirm submission. Credits are held for review.",
    };
    await settleBrandJob(job.id, state, result);
    return presentJob({ ...job, state, result });
  }
  // Retrying a database acknowledgement is safe. Only the operation above creates a paid request.
  try {
    await submittedBrandJob(job.id, requestId);
  } catch {
    await submittedBrandJob(job.id, requestId);
  }
  return presentJob({
    ...job,
    state: "processing",
    provider_request_id: requestId,
  });
}

export async function refreshGeneration(job: BrandJob) {
  const key = jobModel(job);
  if (job.state === "completed" || job.state === "failed")
    return presentJob(job);
  const age = Date.now() - Date.parse(job.created_at);
  async function settle(
    state: "completed" | "failed" | "requires_reconciliation",
    result: Record<string, unknown>,
  ) {
    await settleBrandJob(job.id, state, result);
    return presentJob({ ...job, state, result });
  }
  if (!job.provider_request_id) {
    if (job.state === "queued" && age > 5 * 60_000)
      return settle("requires_reconciliation", {
        message:
          "Submission acknowledgement is missing. Review the reservation.",
      });
    return presentJob(job);
  }
  if (!process.env.FAL_KEY?.trim())
    throw new PlatformError(503, "Provider status is temporarily unavailable.");
  const requestId = acceptedId(job.provider_request_id);
  const endpoint = models[key].endpoint;
  const queue = queueClient(process.env.FAL_KEY);
  const db = adminDb();
  // Rotate unfinished jobs through a bounded cron batch, even when the provider is temporarily unavailable.
  const touched = await db
    .from("brand_jobs")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", job.id)
    .eq("state", job.state)
    .select("id")
    .maybeSingle();
  if (touched.error) throw databaseError();
  if (!touched.data) {
    const changed = await db
      .from("brand_jobs")
      .select("*")
      .eq("id", job.id)
      .eq("workspace_id", job.workspace_id)
      .single();
    if (changed.error) throw databaseError();
    return presentJob(changed.data as BrandJob);
  }
  const video = models[key].kind === "video";
  try {
    const status = await queue.status(endpoint, {
      requestId,
      logs: false,
      abortSignal: AbortSignal.timeout(7000),
    });
    if (status.request_id !== requestId)
      throw new Error("Mismatched acknowledgement.");
    if (status.status !== "COMPLETED") return presentJob(job);
    const output = await queue
      .result(endpoint, { requestId, abortSignal: AbortSignal.timeout(7000) })
      .catch((error) => {
        // A completed job with a signed-in queue error and its matching HTTP 5xx result is unbilled per fal's pricing policy.
        if (
          "error" in status &&
          typeof status.error === "string" &&
          status.error &&
          error?.requestId === requestId &&
          error?.status >= 500 &&
          error?.status <= 599
        )
          return null;
        throw error;
      });
    if (!output)
      return await settle("failed", {
        message:
          "The provider reported a server failure. Reserved credits were released.",
      });
    if (output.requestId && output.requestId !== requestId)
      throw new Error("Mismatched result.");
    const file = await importFalMedia(output.data, video);
    const path =
      job.workspace_id +
      "/generated/" +
      job.id +
      "/" +
      randomUUID() +
      "." +
      file.extension;
    const pending = await db.from("brand_generation_imports").insert({
      job_id: job.id,
      workspace_id: job.workspace_id,
      storage_path: path,
    });
    if (pending.error) throw databaseError();
    const stored = await db.storage.from(BUCKET).upload(path, file.bytes, {
      contentType: file.mime,
      upsert: false,
      cacheControl: "0",
    });
    if (stored.error) throw databaseError();
    const record = await db.rpc("brand_publish_generation", {
      p_job: job.id,
      p_path: path,
      p_mime: file.mime,
      p_name: (
        String(job.payload.title) + (video ? " film" : " photograph")
      ).slice(0, 160),
      p_metadata: {
        jobId: job.id,
        productId: job.payload.productId,
        campaignId: job.payload.campaignId ?? null,
        sourceId: job.payload.sourceId,
        model: key,
        provider: "fal",
        size: file.bytes.length,
        batchId: (job.payload.batch as { id?: string } | undefined)?.id ?? null,
        syntheticModel:
          !video &&
          job.payload.talent === "Synthetic adult model" &&
          !job.payload.modelAssetId,
        style: job.payload.style,
        background: job.payload.background,
        lighting: job.payload.lighting,
        composition: job.payload.composition,
        ratio: job.payload.ratio,
      },
    });
    if (record.error) throw databaseError();
    return presentJob(record.data as BrandJob);
  } catch {
    if (age > 3600_000 && job.state !== "requires_reconciliation")
      return settle("requires_reconciliation", {
        message:
          "The provider output needs review. The existing request is retained.",
      });
    throw new PlatformError(
      503,
      "The result is not available yet. Check this same job again.",
    );
  }
}
export async function discardUnusedGenerationFiles() {
  const db = adminDb();
  const cutoff = new Date(Date.now() - 15 * 60_000).toISOString();
  const imports = db.from("brand_generation_imports");
  const candidates = await imports
    .select("storage_path")
    .or("discard.eq.true,created_at.lt." + cutoff)
    .order("created_at")
    .limit(12);
  if (candidates.error) throw databaseError();
  const outcomes = await Promise.allSettled(
    candidates.data.map(async (item) => {
      // A claimed attempt is ineligible for publication even if an old worker returns.
      const claim = await imports
        .update({ discard: true })
        .eq("storage_path", item.storage_path)
        .select("storage_path")
        .maybeSingle();
      if (claim.error) throw databaseError();
      if (!claim.data) return;
      const removed = await db.storage.from(BUCKET).remove([item.storage_path]);
      if (removed.error) throw databaseError();
      const acknowledged = await imports
        .delete()
        .eq("storage_path", item.storage_path)
        .eq("discard", true);
      if (acknowledged.error) throw databaseError();
    }),
  );
  return outcomes.filter((outcome) => outcome.status === "rejected").length;
}
export async function refreshWorkspaceJob(context: Context, id: string) {
  await limitBrandWrite(context.db, context.workspace.id, context.user.id);
  const job = await readBrandJob(context.workspace.id, context.user.id, id);
  return refreshGeneration(job);
}

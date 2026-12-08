import "server-only";
import { randomUUID } from "node:crypto";
import { adminDb, PlatformError } from "@/lib/platform/server";
import { limitBrandWrite, requireBrandWorkspace } from "./server";
import { inspectStudioVideo, matchesFashionFilmOutput, usableClipLength } from "./video-media";
import { fashionFilmDuration, fashionFilmPresets, isFashionFilmDirection } from "./fashion-film";
import { inspectUtilitySource, utilityFileLimit, type UtilitySource } from "./image-utility";
import {
  readBrandJob,
  readMemberWallet,
  reserveBrandJob,
  settleBrandJob,
  submittedBrandJob,
  type BrandJob,
} from "./credits";
import {
  modelKeys,
  isAdvancedModel,
  isFashionFilmModel,
  isImageUtility,
  type AdvancedModelKey,
  type GenerationInput,
  type ModelKey,
  type PublicJob,
} from "./fal-contract";
import {
  models,
  memberStudioPricing,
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
const assetLabels: Record<Exclude<AdvancedModelKey, "brand-model">, string> = {
  "talking-ad": "Talking ad",
  outfit: "Outfit photo",
  reframe: "Reframed photo",
  "motion-transfer": "Motion transfer",
  "video-upscale": "4K video",
  "background-remove": "Transparent cutout",
  "image-upscale": "2× photo",
};

function generatedAssetName(key: ModelKey, title: string, video: boolean, filmDirection: unknown) {
  if (key === "brand-model") return title.slice(0, 160);
  if (isFashionFilmModel(key) && isFashionFilmDirection(filmDirection)) {
    const name = fashionFilmPresets[filmDirection].label;
    return title.slice(0, 160 - name.length - 3) + " · " + name;
  }
  if (!isAdvancedModel(key)) return (title + (video ? " film" : " photograph")).slice(0, 160);
  const suffix = " · " + assetLabels[key];
  return title.slice(0, 160 - suffix.length) + suffix;
}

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
function talkingScript(model: ModelKey, payload: BrandJob["payload"]) {
  const script = model === "video-fashion-film-audio" ? payload.filmScript
    : model === "talking-ad" ? payload.script : undefined;
  return typeof script === "string" ? { script: script.slice(0, 200) } : {};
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
    modelKey: model,
    ...(isFashionFilmModel(model) && isFashionFilmDirection(job.payload.filmDirection) && {
      filmDirection: job.payload.filmDirection,
    }),
    ...talkingScript(model, job.payload),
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
export async function studioInfo(context: Context, campaignId?: string, model?: ModelKey) {
  const query = context.db.from("brand_jobs").select("*")
    .eq("workspace_id", context.workspace.id).eq("provider", "fal").eq("kind", "generation");
  const filters = { ...(campaignId && { campaignId }), ...(model && { model }) };
  const [history, wallet] = await Promise.all([
    (campaignId || model ? query.contains("payload", filters) : query)
      .order("created_at", { ascending: false })
      .limit(40),
    readMemberWallet(context.workspace.owner_id, context.role, context.user),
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
    ...memberStudioPricing(process.env, context.role, wallet),
    jobs,
  };
}
async function reference(
  context: Context,
  assetId: string | undefined | null,
  kind: "product" | "model" | "still" | "clip" | "motion",
) {
  const isClip = kind === "clip" || kind === "motion";
  if (!assetId) throw new PlatformError(400, isClip ? "Choose a source video." : "Add a source photograph first.");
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
    !(isClip ? data.mime === "video/mp4" : ["image/jpeg", "image/png", "image/webp"].includes(data.mime))
  )
    throw new PlatformError(400, "Choose a matching asset from this workspace.");
  const valid =
    isClip ? data.approved && data.kind === "video"
    : kind === "still"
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
        : "Choose an approved matching workspace reference.",
    );
  if (isClip) {
    let seconds = data.metadata?.durationSeconds;
    if (typeof seconds !== "number") {
      // Previously generated clips predate stored timing. Inspect their private original on demand.
      const original = await context.db.storage.from(BUCKET).download(data.storage_path);
      if (original.error || !original.data) throw databaseError();
      if (original.data.size > 48 * 1024 * 1024) throw new PlatformError(400, "Choose a smaller video.");
      const bytes = Buffer.from(await original.data.arrayBuffer());
      try { seconds = inspectStudioVideo(bytes).durationSeconds; }
      catch { throw new PlatformError(400, "Choose an MP4 with a readable video duration."); }
    }
    if (!usableClipLength(seconds, kind === "motion"))
      throw new PlatformError(400, kind === "motion" ? "Choose a motion reference between 3 and 10 seconds." : "Choose a video up to 10 seconds long.");
  }
  const signed = await context.db.storage
    .from(BUCKET)
    .createSignedUrl(data.storage_path, 3600);
  if (signed.error || !signed.data?.signedUrl)
    throw new PlatformError(
      503,
      "The source asset is temporarily unavailable.",
    );
  return {
    id: data.id as string,
    kind: data.kind as string,
    path: data.storage_path as string,
    url: signed.data.signedUrl,
    metadata: data.metadata as Record<string, unknown> | null,
  };
}

async function outfitReferences(context: Context, ids: string[]) {
  const { data, error } = await context.db.from("brand_products").select("id,asset_id")
    .eq("workspace_id", context.workspace.id).in("id", ids);
  if (error) throw databaseError();
  if (!data || data.length !== ids.length)
    throw new PlatformError(400, "Choose outfit products from the same workspace.");
  const assets = new Map(data.map(row => [row.id, row.asset_id]));
  return Promise.all(ids.map(id => reference(context, assets.get(id), "product")));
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
  const [product, campaign] = await Promise.all([
    input.productId ? context.db.from("brand_products").select("id,name,category,asset_id,colors,materials,details")
      .eq("workspace_id", context.workspace.id).eq("id", input.productId).maybeSingle() : null,
    input.campaignId && input.productId ? context.db.from("brand_campaigns").select("brief")
      .eq("workspace_id", context.workspace.id).eq("product_id", input.productId)
      .eq("id", input.campaignId).maybeSingle() : null,
  ]);
  if (product?.error || campaign?.error) throw databaseError();
  const garment = product?.data ?? null;
  if (input.model !== "brand-model" && !garment) throw new PlatformError(404, "Product unavailable.");
  if (input.model === "brand-model" && (input.productId || input.campaignId))
    throw new PlatformError(400, "Create a brand model in the workspace model library.");
  if (input.campaignId && !campaign?.data)
    throw new PlatformError(400, "Choose a campaign for this product.");
  const video = quote.mode === "video";
  if (input.batch) {
    if (
      video ||
      input.campaignId ||
      !input.productId ||
      isAdvancedModel(input.model) ||
      !input.batch.productIds.includes(input.productId)
    )
      throw new PlatformError(
        400,
        "Choose one of the batch products in the photography studio.",
      );
    const wallet = await readMemberWallet(context.workspace.owner_id, context.role, context.user);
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
  const useSelection = video || input.model === "reframe" || isImageUtility(input.model);
  const sourceKind = input.model === "video-upscale" ? "clip" : useSelection ? "still" : "product";
  const [source, model, garments, motion, endFrame] = await Promise.all([
    garment ? reference(context, useSelection ? input.sourceAssetId : garment.asset_id, sourceKind) : null,
    input.modelAssetId ? reference(context, input.modelAssetId, "model") : null,
    input.model === "outfit" ? outfitReferences(context, input.outfitProductIds ?? []) : [],
    input.model === "motion-transfer" ? reference(context, input.motionAssetId, "motion") : null,
    input.endAssetId ? reference(context, input.endAssetId, "still") : null,
  ]);
  if (isFashionFilmModel(input.model) && (source?.kind === "design" || source?.metadata?.composition === "Flat lay"))
    throw new PlatformError(400, "Choose an approved photograph of the garment on its model.");
  if (
    useSelection && garment && [source, endFrame].some(frame => frame &&
      ((frame.id !== garment.asset_id && frame.metadata?.productId !== garment.id) ||
        (input.campaignId && frame.metadata?.campaignId && frame.metadata.campaignId !== input.campaignId)))
  )
    throw new PlatformError(
      400,
      "Choose an approved asset for this product and campaign.",
    );
  let utilitySource: UtilitySource | undefined;
  if (source && isImageUtility(input.model)) {
    const original = await context.db.storage.from(BUCKET).download(source.path);
    if (original.error || !original.data) throw databaseError();
    if (original.data.size>utilityFileLimit) throw new PlatformError(400,"Choose an approved photo up to 12 MB.");
    try {
      utilitySource = await inspectUtilitySource(Buffer.from(await original.data.arrayBuffer()),input.model);
    } catch {
      throw new PlatformError(400, input.model==="image-upscale"
        ? "Choose a readable, single-frame photo up to 1 megapixel for 2× upscaling."
        : "Choose a readable, single-frame photo up to 4 megapixels for background removal.");
    }
  }
  const providerBody = providerInput(
    input,
    garment,
    source?.url,
    model?.url,
    campaign?.data?.brief,
    { garmentUrls: garments.map(item => item.url), motionUrl: motion?.url, endFrameUrl: endFrame?.url },
  );
  const reservationKey = input.batch
    ? "batch/" + input.batch.id + "/" + input.productId
    : input.requestKey;
  const payload = {
    ...input,
    requestKey: reservationKey,
    title: garment?.name ?? input.modelTraits?.name,
    sourceId: source?.id ?? null,
    endpoint: models[input.model].endpoint,
    ...(utilitySource && {utilitySource}),
  };
  const { job, fresh } = await reserveBrandJob({
    workspaceId: context.workspace.id,
    userId: context.user.id,
    key: reservationKey,
    operation: isAdvancedModel(input.model) ? input.model : video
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
    const file = await importFalMedia(output.data, video, fetch, isImageUtility(key) ? {key,source:job.payload.utilitySource as UtilitySource} : undefined);
    if (isFashionFilmModel(key) && !matchesFashionFilmOutput(file.videoInfo, key === "video-fashion-film-audio")) {
      return settle("requires_reconciliation", {
        message: "The delivered film needs a duration or audio review. The original provider request is retained.",
      });
    }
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
    const portrait = key === "brand-model";
    const direction = {
      style: job.payload.style,
      background: job.payload.background,
      lighting: job.payload.lighting,
      composition: job.payload.composition,
      // Professional films inherit their framing from the actual source.
      ...(!isFashionFilmModel(key) && {ratio: job.payload.ratio}),
    };
    const record = await db.rpc("brand_publish_generation", {
      p_job: job.id,
      p_path: path,
      p_mime: file.mime,
      p_name: generatedAssetName(key, String(job.payload.title), video, job.payload.filmDirection),
      p_metadata: {
        jobId: job.id,
        productId: job.payload.productId,
        campaignId: job.payload.campaignId ?? null,
        sourceId: job.payload.sourceId,
        model: key,
        provider: "fal",
        size: file.bytes.length,
        batchId: (job.payload.batch as { id?: string } | undefined)?.id ?? null,
        syntheticModel: portrait || (!video && job.payload.talent === "Synthetic adult model" && !job.payload.modelAssetId),
        ...direction,
        ...(isFashionFilmModel(key) && {
          filmDirection: job.payload.filmDirection,
          requestedDurationSeconds: fashionFilmDuration,
          nativeAudioRequested: key === "video-fashion-film-audio",
        }),
        ...talkingScript(key, job.payload),
        ...file.videoInfo,
        ...(portrait && {
          modelProfile: { name: job.payload.title, ...direction },
          modelTraits: job.payload.modelTraits,
        }),
        ...(typeof job.payload.modelAssetId === "string" && { modelAssetId: job.payload.modelAssetId }),
        ...(key === "outfit" && { outfitProductIds: job.payload.outfitProductIds }),
        ...(key === "motion-transfer" && { motionAssetId: job.payload.motionAssetId }),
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

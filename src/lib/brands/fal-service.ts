import "server-only";
import { isSpeechEngine, motionReference, timedVideo } from "./studio-engines";
import { speechAudio } from "./speech-audio";
import { advanceSpeech, scribeCues } from "./speech-workflow";
import { randomUUID } from "node:crypto";
import { adminDb, PlatformError } from "@/lib/platform/server";
import { limitBrandWrite, requireBrandWorkspace } from "./server";
import { inspectStudioVideo, matchesFashionFilmOutput, matchesMiniMaxOutput, usableClipLength } from "./video-media";
import { fashionFilmDuration, fashionFilmPresets, isFashionFilmDirection } from "./fashion-film";
import { planMiniMaxAd } from "./minimax-ad";
import { falBudget } from "./test-budget";
import { miniMaxStartingFrame } from "./minimax-frame";
import { campaignDeskSchema, deskVideoDirection, isDeskVideo, type CampaignDeskChoices } from "./campaign-desk-options";
import { advanceMiniMax, type QueueOutput } from "./minimax-workflow";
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
  supportsPhotoReference,
  findStudioQuote,
  type AdvancedModelKey,
  type GenerationInput,
  type ModelKey,
  type PublicJob,
} from "./fal-contract";
import { isUgcModel } from "./fashion-studio";
import { castMember, directorBriefSchema, directorVideoFields, matchesOpeningFrame, matchesDirectorPreview, uploadedLocation } from "./fashion-director";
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
  if (key === "video-minimax") return title.slice(0, 142) + " · MiniMax ad";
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
    : (model === "talking-ad" || isSpeechEngine(model)) ? payload.script : undefined;
  return typeof script === "string" ? { script: script.slice(0, 200) } : {};
}

export function presentJob(job: BrandJob): PublicJob {
  const model = jobModel(job);
  const director = job.payload.director ? directorBriefSchema.safeParse(job.payload.director).data : undefined;
  return {
    ...(director ? { director } : {}),
    id: job.id,
    productId: typeof job.payload.productId === "string" ? job.payload.productId : undefined,
    campaignId: typeof job.payload.campaignId === "string" ? job.payload.campaignId : undefined,
    state: job.state,
    title: String(job.payload.title ?? "Product generation"),
    model: models[model].label,
    modelKey: model,
    ...(supportsPhotoReference(model) && { onModelLook: job.payload.composition !== "Flat lay" && (job.payload.style === "On-model" ||
      job.payload.talent === "Synthetic adult model" || typeof job.payload.modelAssetId === "string") }),
    ...(typeof job.payload.draftAssetId==="string" && {draftAssetId:job.payload.draftAssetId}),
    ...(typeof job.payload.durationSeconds === "number" && { durationSeconds: job.payload.durationSeconds }),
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
    statusDetail: typeof job.result?.message === "string" ? job.result.message
      : model === "video-minimax" && job.state === "processing"
        ? `Rendering shot 1 of ${planMiniMaxAd(Number(job.payload.durationSeconds)).shotSeconds.length}.` : null,
  };
}
export async function studioInfo(context: Context, campaignId?: string, model?: ModelKey, sourceId?: string) {
  const query = context.db.from("brand_jobs").select("*")
    .eq("workspace_id", context.workspace.id).eq("provider", "fal").eq("kind", "generation");
  const filters = { ...(campaignId && { campaignId }), ...(model && { model }), ...(sourceId && { sourceId }) };
  const [history, wallet] = await Promise.all([
    (campaignId || model || sourceId ? query.contains("payload", filters) : query)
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
      .select("id,approved,fidelity_review,metadata")
      .eq("workspace_id", context.workspace.id)
      .in("id", assetIds);
    if (result.error) throw databaseError();
    const byId = new Map(result.data.map((a) => [a.id, a]));
    for (const job of jobs) {
      const asset = byId.get(job.assetId);
      if (asset) {
        job.approved = asset.approved;
        if (job.script && typeof asset.metadata?.subtitleText === "string")
          job.subtitleText = asset.metadata.subtitleText.slice(0, 320);
        if (job.script && Array.isArray(asset.metadata?.subtitleCues)) job.subtitleCues = asset.metadata.subtitleCues;
        if (job.modelKey==="video-draft" && typeof asset.metadata?.draftExpiresAt==="number") job.draftExpiresAt=asset.metadata.draftExpiresAt;
        job.review = asset.fidelity_review;
      } else job.assetId = null;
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
  kind: "product" | "model" | "location" | "still" | "clip" | "motion" | "movement" | "draft",
) {
  const isClip = kind === "clip" || kind === "motion" || kind==="movement" || kind==="draft";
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
    : kind === "location" ? data.approved && data.kind === "image" && data.metadata?.purpose === "location-reference"
    : kind === "still"
      ? data.approved && data.metadata?.purpose !== "location-reference" && ["product", "image", "design"].includes(data.kind)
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
  if (isClip && kind!=="draft") {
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
    if(kind==="movement") {
      if(typeof seconds!=="number" || seconds<3 || seconds>30 || data.metadata?.purpose!=="motion-reference")
        throw new PlatformError(400,"Upload a 3–30 second MP4 reference.");
    } else if (!usableClipLength(seconds, kind === "motion"))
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

async function framedSource(db: Context["db"], path: string, ratio: CampaignDeskChoices["ratio"]) {
  const original = await db.storage.from(BUCKET).download(path);
  if (original.error || !original.data) throw databaseError();
  if (original.data.size > 12 * 1024 * 1024)
    throw new PlatformError(400, "Choose an approved photograph up to 12 MB for this video.");
  return miniMaxStartingFrame(Buffer.from(await original.data.arrayBuffer()), ratio);
}

async function dispatch(endpoint: string, body: object, jobId: string) {
  const queue = queueClient(process.env.FAL_KEY!);
  const ack = await queue.submit(endpoint, {
    input: body,
    abortSignal: AbortSignal.timeout(12_000),
    headers: { "X-Fal-Store-IO": "0" },
    tags: { wearit_job: jobId },
    storageSettings: { expiresIn: "1d" },
    startTimeout: 1200,
  });
  return acceptedId(ack.request_id);
}

export async function submitGeneration(
  context: Context,
  input: GenerationInput,
) {
  if (!["owner", "editor"].includes(context.role))
    throw new PlatformError(403, "Editing access is required.");
  const director = input.director;
  const preview = director && supportsPhotoReference(input.model) ? director : undefined;
  const locationId = preview && uploadedLocation(preview);
  if (preview) {
    const preset = castMember(preview.model);
    input = { ...input, style:"On-model", composition:"Full-length portrait", ratio:preview.ratio,
      talent:preset ? "Synthetic adult model" : "My reference model",
      modelAssetId:preset ? undefined : preview.model };
  } else if (director && input.model!=="video-finish") {
    // Both the video direction and billable duration come from the reviewed brief.
    input = { ...input, ...directorVideoFields(director) };
  }
  await limitBrandWrite(context.db, context.workspace.id, context.user.id);
  const quote = findStudioQuote(studioQuotes(process.env), input.model, input.durationSeconds);
  if (!quote) throw new PlatformError(400, "Choose an available model and duration.");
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
  const useSelection = video || Boolean(input.sourceAssetId) || input.model === "reframe" || isImageUtility(input.model);
  const sourceKind = input.model === "video-upscale" ? "clip" : useSelection ? "still" : "product";
  const [source, model, garments, motion, endFrame, location, draft] = await Promise.all([
    garment ? reference(context, useSelection ? input.sourceAssetId : garment.asset_id, sourceKind) : null,
    input.modelAssetId ? reference(context, input.modelAssetId, "model") : null,
    input.model === "outfit" ? outfitReferences(context, input.outfitProductIds ?? []) : [],
    motionReference(input.model) || preview?.motionAssetId
      ? reference(
          context,
          input.motionAssetId ?? preview?.motionAssetId,
          director?.engine === "video-motion" ? "movement" : "motion",
        )
      : null,
    input.endAssetId ? reference(context, input.endAssetId, "still") : null,
    locationId ? reference(context, locationId, "location") : null,
    input.draftAssetId ? reference(context, input.draftAssetId, "draft") : null,
  ]);
  if (
    motion &&
    director &&
    (motion.metadata?.purpose !== "motion-reference" ||
      Math.ceil(Number(motion.metadata?.durationSeconds)) !== director.seconds)
  )
    throw new PlatformError(400, "The clip duration must match the motion quote.");
  const meta = draft?.metadata;
  const draftId = meta?.draftId;
  if (
    input.model === "video-finish" &&
    (!director ||
      !meta ||
      typeof draftId !== "string" ||
      meta.model !== "video-draft" ||
      meta.productId !== input.productId ||
      meta.campaignId !== input.campaignId ||
      meta.sourceId !== source?.id ||
      !matchesDirectorPreview(meta.director, director) ||
      meta.requestedDurationSeconds !== input.durationSeconds ||
      typeof meta.draftExpiresAt !== "number" ||
      meta.draftExpiresAt <= Date.now())
  )
    throw new PlatformError(400, "Choose a current, approved Kling draft from this scene.");
  if (
    director &&
    video &&
    (source?.kind !== "image" ||
      source.metadata?.campaignId !== input.campaignId ||
      !matchesOpeningFrame(source.metadata?.director, director))
  )
    throw new PlatformError(400, "Choose the approved preview for this exact scene and campaign.");
  if (
    (isFashionFilmModel(input.model) || input.model === "talking-ad") &&
    (source?.kind === "design" || source?.metadata?.composition === "Flat lay")
  )
    throw new PlatformError(400, "Choose an approved photograph of the garment on its model.");
  if (
    isUgcModel(input.model) &&
    source?.kind === "image" &&
    (source.metadata?.campaignId !== input.campaignId ||
      !(source.metadata?.syntheticModel || source.metadata?.modelAssetId || source.metadata?.style === "On-model"))
  )
    throw new PlatformError(400, "Choose an approved creator portrait from this campaign.");
  if (input.model === "video-minimax" && source?.kind === "design")
    throw new PlatformError(400, "Choose an approved product photograph.");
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
  const parsedDesk = campaignDeskSchema.safeParse(campaign?.data?.brief?.desk);
  const desk = !director && parsedDesk.success ? parsedDesk.data : undefined;
  const videoDesk = input.model === "video-minimax" && desk && isDeskVideo(desk.format) ? desk : undefined;
  const videoSettings = videoDesk
    ? { videoDirection: deskVideoDirection(videoDesk), videoRatio: videoDesk.ratio }
    : director && video ? { videoRatio: director.ratio } : {};
  const providerBody = providerInput(
    { ...input, ...videoSettings },
    garment,
    videoDesk && source ? await framedSource(context.db, source.path, videoDesk.ratio) : source?.url,
    model?.url,
    !director && campaign?.data ? { ...campaign.data.brief, desk } : undefined,
    {draftId:typeof draftId==="string"?draftId:undefined, garmentUrls: garments.map(item => item.url), motionUrl: motion?.url, endFrameUrl: endFrame?.url, locationUrl: location?.url },
  );
  const reservationKey = draft ? "finish/"+draft.id : input.batch
    ? "batch/" + input.batch.id + "/" + input.productId
    : input.requestKey;
  const payload = {
    ...input,
    ...videoSettings,
    // Only server-validated, newly reserved Studio renders may dispatch follow-up stages.
    ...((input.model === "video-minimax" || isSpeechEngine(input.model)) && { studioRender: 1 }),
    ...(desk && { campaignFormat: desk.format }),
    ...(!video && desk?.location && models[input.model].kind === "edit" && { campaignLocation: desk.location }),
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
    requestId = await dispatch(models[input.model].endpoint, providerBody, job.id);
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
  const miniMax = key === "video-minimax";
  const speech=isSpeechEngine(key);
  if (job.state === "completed" || job.state === "failed" || ((miniMax || speech) && job.state === "requires_reconciliation"))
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
    .select("*")
    .maybeSingle();
  if (touched.error) throw databaseError();
  async function latest() {
    const changed = await db
      .from("brand_jobs")
      .select("*")
      .eq("id", job.id)
      .eq("workspace_id", job.workspace_id)
      .single();
    if (changed.error) throw databaseError();
    return changed.data as BrandJob;
  }
  if (!touched.data) return presentJob(await latest());
  job = touched.data as BrandJob;

  async function saveProgress(expected: BrandJob, result: Record<string, unknown>) {
    const changed = await db.from("brand_jobs")
      .update({ result, updated_at: new Date().toISOString() })
      .eq("id", expected.id).eq("state", "processing")
      .eq("result", JSON.stringify(expected.result)).select("*").maybeSingle();
    if (changed.error) throw databaseError();
    return changed.data ? changed.data as BrandJob : null;
  }
  async function readResult(stageEndpoint: string, stageId: string) {
    const value = await queue.result(stageEndpoint, { requestId: stageId, abortSignal: AbortSignal.timeout(7000) });
    if (value.requestId && value.requestId !== stageId) throw new Error("Mismatched result.");
    return value.data;
  }
  async function poll(stageEndpoint: string, stageId: string): Promise<QueueOutput> {
    const status = await queue.status(stageEndpoint, { requestId: stageId, logs: false, abortSignal: AbortSignal.timeout(7000) });
    if (status.request_id !== stageId) throw new Error("Mismatched acknowledgement.");
    if (status.status !== "COMPLETED") return { status: "waiting" };
    try {
      return { status: "ready", data: await readResult(stageEndpoint, stageId) };
    } catch (error) {
      // A matching server failure from a completed queue request is unbilled under fal's pricing policy.
      const failure = error as { requestId?: string; status?: number };
      if ("error" in status && typeof status.error === "string" && status.error &&
          failure?.requestId === stageId && failure?.status && failure.status >= 500 && failure.status <= 599) {
        return { status: "unbilled" };
      }
      throw error;
    }
  }
  const video = models[key].kind === "video";
  const videoRatio = campaignDeskSchema.shape.ratio.optional().parse(job.payload.videoRatio);
  try {
    let data: unknown;
    let transcript:unknown;
    let renderRequestIds: string[] | undefined;
    const failed = () => settle("failed", { message: "The provider reported a server failure. Reserved credits were released." });
    if (speech) {
      const price = findStudioQuote(studioQuotes(process.env), key);
      const step = await advanceSpeech(job, endpoint, {
        poll,
        latest,
        save: saveProgress,
        result: readResult,
        audio: async (data) => {
          const take = await importFalMedia(data, true);
          if (!take.videoInfo?.hasAudio || Math.abs(take.videoInfo.pictureDurationSeconds - 10) > 0.6) return null;
          return speechAudio(take.bytes).catch(() => null);
        },
        canSubmit:
          job.payload.studioRender === 1 &&
          !!price?.enabled &&
          price.estimatedUsd <= falBudget().ceiling &&
          Math.round(price.estimatedUsd * 1e6) <= job.estimate_micros,
        submit: (name, body) => dispatch(name, body, job.id),
      });
      if (step.kind === "working") return presentJob(step.job);
      if (step.kind === "review") return settle("requires_reconciliation", step.job.result);
      if (step.kind === "failed") return failed();
      if (step.kind !== "ready") return presentJob(job);
      data = step.data;
      renderRequestIds = step.requestIds;
      transcript = step.transcript;
    } else if (miniMax) {
      if (job.result.miniMaxReview) return settle("requires_reconciliation", job.result);
      const progress = { poll, latest, save: saveProgress, now: Date.now() };
      const price = findStudioQuote(studioQuotes(process.env), key, Number(job.payload.durationSeconds));
      const step = await advanceMiniMax(job, job.payload.studioRender !== 1
        ? { ...progress, settleOnly: true }
        : {
          ...progress,
          result: readResult,
          canSubmit: !!price?.enabled && price.estimatedUsd <= falBudget().ceiling &&
            Math.round(price.estimatedUsd * 1e6) <= job.estimate_micros,
          submit: (stageEndpoint, body) => dispatch(stageEndpoint, body, job.id),
          source: async () => {
            const asset = await db.from("brand_assets").select("storage_path").eq("workspace_id", job.workspace_id)
              .eq("id", job.payload.sourceId).eq("approved", true).maybeSingle();
            if (asset.error || !asset.data?.storage_path?.startsWith(job.workspace_id + "/")) throw databaseError();
            // A Director preview was already composed and approved at the target ratio.
            if (videoRatio && !job.payload.director) return framedSource(db, asset.data.storage_path, videoRatio);
            const signed = await db.storage.from(BUCKET).createSignedUrl(asset.data.storage_path, 3600);
            if (signed.error || !signed.data?.signedUrl) throw databaseError();
            return signed.data.signedUrl;
          },
        });
      if (step.kind === "working") return presentJob(step.job);
      if (step.kind === "review") return settle("requires_reconciliation", step.job.result);
      if (step.kind === "failed") return failed();
      data = step.data;
      renderRequestIds = step.requestIds;
    } else {
      const output = await poll(endpoint, requestId);
      if (output.status === "waiting") return presentJob(job);
      if (output.status === "unbilled") return failed();
      data = output.data;
    }
    const file = await importFalMedia(data, video, fetch, isImageUtility(key) ? {key,source:job.payload.utilitySource as UtilitySource} : undefined);
    const delivered = file.videoInfo?.pictureDurationSeconds ?? 0;
    const subtitleCues = scribeCues(transcript, delivered);
    const draft = data as { draft_id?: unknown; draft_expires_at?: unknown };
    if (
      key === "video-draft" &&
      (typeof draft.draft_id !== "string" ||
        !draft.draft_id ||
        typeof draft.draft_expires_at !== "number" ||
        draft.draft_expires_at <= Date.now())
    )
      return settle("requires_reconciliation", {
        ...job.result,
        message: "The provider did not return a usable draft. Check the existing render.",
      });
    if (
      (speech &&
        (!file.videoInfo?.hasAudio ||
          delivered <= 0 ||
          delivered > 10.6 ||
          (key === "ugc-muse" && delivered < 9.4))) ||
      (timedVideo(key) &&
        Math.abs(delivered - Number(job.payload.durationSeconds)) > (key === "video-motion" ? 1.1 : 0.55))
    )
      return settle("requires_reconciliation", {
        ...job.result,
        message: "The delivered film needs a duration or audio review. Keep the existing request.",
      });
    if (miniMax && !matchesMiniMaxOutput(file.videoInfo, Number(job.payload.durationSeconds), videoRatio)) {
      return settle("requires_reconciliation", {
        ...job.result, message: "The assembled MP4 needs a framing, duration or audio review. The existing provider requests are retained.",
      });
    }
    if (key === "talking-ad" && (!file.videoInfo?.hasAudio || Math.abs(file.videoInfo.pictureDurationSeconds - 10) > 0.5)) {
      return settle("requires_reconciliation", {
        ...job.result, message: "This creator clip needs an audio or duration check. No new render has been requested.",
      });
    }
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
      background: job.payload.campaignLocation ?? job.payload.background,
      lighting: job.payload.lighting,
      composition: job.payload.composition,
      // Professional films inherit their framing from the actual source.
      ...(!isFashionFilmModel(key) && !miniMax && {ratio: job.payload.ratio}),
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
        ...(job.payload.director ? { director: job.payload.director } : {}),
        ...(typeof job.payload.campaignFormat === "string" && { campaignFormat: job.payload.campaignFormat }),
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
        ...(speech && {
          renderRequestIds,
          requestedDurationSeconds: 10,
          ...(subtitleCues.length && { subtitleCues, subtitleText: subtitleCues.map((c) => c.text).join(" ") }),
        }),
        ...(timedVideo(key) && { requestedDurationSeconds: job.payload.durationSeconds }),
        ...(key === "video-draft" && { draftId: draft.draft_id, draftExpiresAt: draft.draft_expires_at }),
        ...(key === "video-finish" && { draftAssetId: job.payload.draftAssetId }),
        ...(key === "talking-ad" && { requestedDurationSeconds: 10, nativeAudioRequested: true }),
        ...(miniMax && { requestedDurationSeconds: job.payload.durationSeconds, adPrompt: job.payload.adPrompt, renderRequestIds }),
        ...(videoRatio && { ratio: videoRatio }),
        ...file.videoInfo,
        ...(portrait && {
          modelProfile: { name: job.payload.title, ...direction },
          modelTraits: job.payload.modelTraits,
        }),
        ...(typeof job.payload.modelAssetId === "string" && { modelAssetId: job.payload.modelAssetId }),
        ...(key === "outfit" && { outfitProductIds: job.payload.outfitProductIds }),
        ...(motionReference(key) && { motionAssetId: job.payload.motionAssetId }),
      },
    });
    if (record.error) throw databaseError();
    return presentJob(record.data as BrandJob);
  } catch {
    if ((miniMax||speech) && age > 3600_000) {
      const reason = "The existing provider stage needs review. Reserved spend is held pending reconciliation.";
      // Mark only the stale stage. An acknowledgement or concurrent poll can already have advanced the job.
      const held = await saveProgress(job, { ...job.result, message: reason, ...(speech?{speechHold:true}:{miniMaxReview:true}) });
      return held ? settle("requires_reconciliation", held.result) : presentJob(await latest());
    }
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

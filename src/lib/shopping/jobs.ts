import { createHash } from "node:crypto";
import { adminDb, PlatformError } from "@/lib/platform/server";
import { reserveCredit, settleCredit } from "@/lib/platform/credits";
import {
  providerReady,
  readTask,
  selectedProvider,
  ShoppingError,
  spendCap,
  submit,
  taskPriority,
} from "./providers";
import type { Market, Mode, Offer, Provider, SearchResult } from "./types";

type Job = {
  id: string;
  user_id: string;
  mode: Mode;
  provider: Provider;
  market: Market;
  label: string;
  request_key: string;
  status: string;
  exact_match: boolean;
  base_offer_id: string | null;
  task_id: string | null;
  cache_key: string | null;
  reservation_id: string | null;
  settled_at: string | null;
  image_path: string | null;
  failure: string | null;
  created_at: string;
};
// Only a settled, terminal failure may authorize a new provider submission.
export class ReleasedSearchError extends ShoppingError {}
type Input = {
  key: string;
  mode: Mode;
  market: Market;
  query: string;
  exact: boolean;
  offerId: string | null;
  image?: Buffer;
};
const bucket = "wearit-private";
const dbError = () =>
  new ShoppingError(
    "Shopping history is temporarily unavailable. Reopen your search to check its status.",
    503,
    false,
  );
async function lookup(
  userId: string,
  field: "id" | "request_key",
  value: string,
): Promise<Job | null> {
  const r = await adminDb()
    .from("search_history")
    .select("*")
    .eq("user_id", userId)
    .eq(field, value)
    .maybeSingle();
  if (r.error) throw dbError();
  return r.data;
}
async function update(job: Job, values: Partial<Job>) {
  const r = await adminDb()
    .from("search_history")
    .update(values)
    .eq("id", job.id)
    .eq("user_id", job.user_id);
  if (r.error) throw dbError();
  Object.assign(job, values);
}
async function baseOffer(
  userId: string,
  id: string | null,
): Promise<Offer | undefined> {
  if (!id) return;
  const r = await adminDb()
    .from("product_offers")
    .select("id,payload")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (r.error) throw dbError();
  if (!r.data?.payload.compare)
    throw new ShoppingError(
      "Retailer comparison is unavailable for this offer.",
      404,
    );
  return { ...r.data.payload, id: r.data.id };
}
async function cleanup(job: Job) {
  if (job.image_path) {
    const { error } = await adminDb()
      .storage.from(bucket)
      .remove([job.image_path]);
    if (!error) await update(job, { image_path: null });
  }
}
async function settle(job: Job, outcome: "committed" | "released") {
  if (job.reservation_id && !job.settled_at) {
    await settleCredit(job.user_id, job.reservation_id, outcome);
    await update(job, { settled_at: new Date().toISOString() });
  }
}
async function complete(job: Job, offers: Offer[]): Promise<SearchResult> {
  if (offers.length) {
    const rows = offers.map((offer, position) => ({
      user_id: job.user_id,
      search_id: job.id,
      position,
      payload: { ...offer, id: "" },
    }));
    const r = await adminDb()
      .from("product_offers")
      .upsert(rows, { onConflict: "search_id,position" });
    if (r.error) throw dbError();
  }
  if (job.cache_key && job.reservation_id) {
    const ttl = Math.min(
      1440,
      Math.max(0, Number(process.env.SHOPPING_CACHE_MINUTES ?? "30") || 0),
    );
    if (ttl > 0)
      await adminDb()
        .from("search_cache")
        .upsert({
          cache_key: job.cache_key,
          offers,
          expires_at: new Date(Date.now() + ttl * 60000).toISOString(),
        });
  }
  await update(job, { status: "done" });
  return completed(job);
}
async function completed(job: Job): Promise<SearchResult> {
  await settle(job, "committed");
  await cleanup(job);
  const r = await adminDb()
    .from("product_offers")
    .select("id,payload")
    .eq("user_id", job.user_id)
    .eq("search_id", job.id)
    .order("position");
  if (r.error) throw dbError();
  return {
    id: job.id,
    status: "done",
    label: job.label,
    offers: r.data.map((v) => ({ ...v.payload, id: v.id })),
  };
}
async function failed(job: Job, e: unknown, uncertain: boolean) {
  const known = e instanceof ShoppingError && e.confirmed;
  const review = uncertain && !known;
  const failure = review
    ? "The provider did not confirm this request. Contact support with search " +
      job.id +
      " before retrying."
    : e instanceof ShoppingError || e instanceof PlatformError
      ? e.message
      : "This search could not be started.";
  await update(job, { status: review ? "review" : "failed", failure });
  if (!review) {
    await settle(job, "released");
    await cleanup(job);
    const status =
      e instanceof ShoppingError || e instanceof PlatformError ? e.status : 500;
    return new ReleasedSearchError(failure, status);
  }
  return e;
}
const pending = (job: Job): SearchResult => ({
  id: job.id,
  status: "pending",
  offers: [],
  label: job.label,
});
async function resolve(job: Job): Promise<SearchResult> {
  if (job.status === "done") return completed(job);
  if (job.status === "failed" || job.status === "review") {
    const message = job.failure ?? "This search could not be completed.";
    if (job.status === "failed") {
      await settle(job, "released");
      await cleanup(job);
      throw new ReleasedSearchError(message, 409);
    }
    throw new ShoppingError(message, 409);
  }
  if (job.status === "starting" || !job.task_id) {
    if (Date.now() - Date.parse(job.created_at) > 180000)
      throw new ShoppingError(
        "The submission was interrupted. Contact support with search " +
          job.id +
          " before retrying.",
        409,
      );
    return pending(job);
  }
  const now = Date.now();
  const claim = await adminDb()
    .from("search_history")
    .update({ last_poll: new Date(now).toISOString() })
    .eq("id", job.id)
    .eq("user_id", job.user_id)
    .eq("status", "pending")
    .or("last_poll.is.null,last_poll.lt." + new Date(now - 3500).toISOString())
    .select("id")
    .maybeSingle();
  if (claim.error) throw dbError();
  if (!claim.data) return pending(job);
  const base = await baseOffer(job.user_id, job.base_offer_id);
  let result;
  try {
    result = await readTask(job.task_id, {
      mode: job.mode,
      market: job.market,
      base,
    });
  } catch (e) {
    if (
      e instanceof ShoppingError &&
      e.confirmed &&
      e.message === "Google Shopping could not finish this search."
    ) {
      throw await failed(job, e, false);
    }
    // Status reads are free and may be safely retried without submitting another task.
    return pending(job);
  }
  return "offers" in result ? complete(job, result.offers) : pending(job);
}
export async function getSearch(userId: string, id: string) {
  const job = await lookup(userId, "id", id);
  if (!job) throw new ShoppingError("Search was not found.", 404);
  return resolve(job);
}
export async function startSearch(
  userId: string,
  input: Input,
): Promise<SearchResult> {
  const previous = await lookup(userId, "request_key", input.key);
  if (previous) return resolve(previous);
  const base = await baseOffer(userId, input.offerId);
  const provider = base?.source ?? selectedProvider();
  const market = base?.market ?? input.market;
  if (input.exact && provider !== "serpapi")
    throw new ShoppingError(
      "Exact-image searches require the SerpApi provider.",
    );
  const cacheInput =
    input.mode === "text"
      ? input.query.trim().replace(/\s+/g, " ").toLowerCase()
      : input.mode === "compare"
        ? base?.id
        : null;
  const digest = cacheInput
    ? createHash("sha256")
        .update([userId, provider, market, input.mode, cacheInput].join("|"))
        .digest("hex")
    : null;
  const label =
    base?.title ?? (input.mode === "image" ? "Screenshot search" : input.query);
  const db = adminDb();
  const cached = digest
    ? await db
        .from("search_cache")
        .select("offers")
        .eq("cache_key", digest)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle()
    : null;
  if (!cached?.data) {
    providerReady(provider);
    spendCap("SHOPPING_REQUEST_MAX_USD");
  }
  const insert = await db
    .from("search_history")
    .insert({
      user_id: userId,
      request_key: input.key,
      mode: input.mode,
      market,
      label,
      provider,
      cache_key: digest,
      exact_match: input.exact,
      base_offer_id: input.offerId,
    })
    .select("*")
    .single();
  if (insert.error) {
    if (insert.error.code === "23505") {
      const duplicate = await lookup(userId, "request_key", input.key);
      if (duplicate) return resolve(duplicate);
      if (digest) {
        const active = await db
          .from("search_history")
          .select("*")
          .eq("user_id", userId)
          .eq("cache_key", digest)
          .in("status", ["starting", "pending", "done"])
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (active.data) return resolve(active.data);
      }
    }
    throw dbError();
  }
  const job: Job = insert.data;
  if (cached?.data) return complete(job, cached.data.offers);
  let sent = false;
  try {
    const reservation = await reserveCredit({
      userId,
      key: "shopping:" + input.key,
      kind: "search",
      costUsd: spendCap("SHOPPING_REQUEST_MAX_USD"),
    });
    if (!reservation.fresh)
      throw new ShoppingError("This search is already processing.", 409, false);
    job.reservation_id = reservation.id;
    await update(job, { reservation_id: reservation.id });
    let imageUrl: string | undefined;
    if (input.image) {
      const path = userId + "/search/" + job.id + ".jpg";
      await update(job, { image_path: path });
      const uploaded = await db.storage.from(bucket).upload(path, input.image, {
        contentType: "image/jpeg",
        upsert: false,
      });
      if (uploaded.error)
        throw new ShoppingError(
          "Could not securely store the screenshot.",
          503,
        );
      const signed = await db.storage
        .from(bucket)
        .createSignedUrl(
          path,
          provider === "dataforseo" && taskPriority() === 1 ? 3600 : 900,
        );
      if (!signed.data?.signedUrl)
        throw new ShoppingError("Could not authorize the screenshot.", 503);
      imageUrl = signed.data.signedUrl;
    }
    sent = true;
    const result = await submit(provider, {
      mode: input.mode,
      market,
      query: input.query,
      imageUrl,
      exact: input.exact,
      base,
    });
    if ("offers" in result) return await complete(job, result.offers);
    await update(job, { task_id: result.taskId, status: "pending" });
    return pending(job);
  } catch (e) {
    if (job.status !== "done") throw await failed(job, e, sent);
    throw e;
  }
}

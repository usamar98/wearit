import { normalize, row, rows } from "./normalize";
import {
  markets,
  type Market,
  type Mode,
  type Offer,
  type Provider,
} from "./types";

export class ShoppingError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly confirmed = true,
  ) {
    super(message);
  }
}
export function selectedProvider(): Provider {
  const p = process.env.SHOPPING_PROVIDER || "dataforseo";
  if (p !== "serpapi" && p !== "dataforseo")
    throw new ShoppingError("The shopping provider needs configuration.", 503);
  return p;
}
export function providerReady(p: Provider) {
  if (
    p === "dataforseo"
      ? !(process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD)
      : !process.env.SERPAPI_API_KEY
  )
    throw new ShoppingError(
      "Live shopping is awaiting provider setup. You can still explore the seasonal edits.",
      503,
    );
}
export function spendCap(
  key: "SHOPPING_REQUEST_MAX_USD" | "GEMINI_REQUEST_MAX_USD",
) {
  const value = Number(process.env[key]);
  if (!Number.isFinite(value) || value <= 0)
    throw new ShoppingError(
      "Provider spending limits need configuration.",
      503,
    );
  return value;
}
type Request = {
  mode: Mode;
  market: Market;
  query?: string;
  imageUrl?: string;
  exact?: boolean;
  base?: Offer;
};
const paths = {
  text: "merchant/google/products",
  image: "serp/google/search_by_image",
  compare: "merchant/google/sellers",
};
export function taskPriority() {
  return process.env.DATAFORSEO_TASK_PRIORITY === "1" ? 1 : 2;
}
async function dataForSeo(path: string, body?: object) {
  const auth = Buffer.from(
    process.env.DATAFORSEO_LOGIN + ":" + process.env.DATAFORSEO_PASSWORD,
  ).toString("base64");
  const response = await fetch("https://api.dataforseo.com/v3/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Basic " + auth,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify([body]) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(18000),
  });
  if (!response.ok)
    throw new ShoppingError(
      "The shopping provider is unavailable. Try again later.",
      502,
      response.status < 500,
    );
  const result = row(await response.json());
  if (result.status_code !== 20000)
    throw new ShoppingError(
      "The shopping provider could not process the request.",
      502,
    );
  const task = rows(result.tasks)[0];
  if (!task)
    throw new ShoppingError(
      "The provider returned an incomplete task.",
      502,
      false,
    );
  return task;
}
export type ProviderResult = { offers: Offer[] } | { taskId: string };
export async function submit(
  p: Provider,
  args: Request,
): Promise<ProviderResult> {
  providerReady(p);
  const { mode, market, base, query, imageUrl, exact } = args;
  if (p === "dataforseo") {
    if (exact)
      throw new ShoppingError(
        "Exact image matching requires the SerpApi provider.",
      );
    const inputs =
      mode === "compare"
        ? { ...base?.compare, depth: 10 }
        : mode === "image"
          ? { image_url: imageUrl, depth: 10, resolve_goto_urls: true }
          : { keyword: query, depth: 40 };
    const task = await dataForSeo(paths[mode] + "/task_post", {
      location_code: markets[market].location,
      language_code: "en",
      priority: taskPriority(),
      ...inputs,
    });
    if (task.status_code !== 20100 || typeof task.id !== "string")
      throw new ShoppingError(
        "Google Shopping declined this task. Check the provider settings.",
        502,
      );
    return { taskId: task.id };
  }
  const params = new URLSearchParams({
    api_key: process.env.SERPAPI_API_KEY!,
    hl: "en",
  });
  if (mode === "text") {
    params.set("engine", "google_shopping");
    params.set("q", query!);
    params.set("gl", market.toLowerCase());
  }
  if (mode === "image") {
    params.set("engine", "google_lens");
    params.set("type", exact ? "exact_matches" : "visual_matches");
    params.set("country", market.toLowerCase());
    params.set("url", imageUrl!);
    params.set("auto_crop", "true");
    params.set("safe", "active");
  }
  if (mode === "compare") {
    params.set("engine", "google_immersive_product");
    params.set("page_token", base!.compare!.page_token!);
  }
  const response = await fetch("https://serpapi.com/search.json?" + params, {
    cache: "no-store",
    signal: AbortSignal.timeout(40000),
  });
  if (!response.ok)
    throw new ShoppingError(
      "The shopping provider could not complete the request.",
      502,
      response.status < 500,
    );
  const data = row(await response.json());
  if (data.error) {
    if (
      typeof data.error === "string" &&
      /hasn.t returned any results|no results/i.test(data.error)
    )
      return { offers: [] };
    throw new ShoppingError("The shopping provider reported an error.", 502);
  }
  return { offers: normalize(p, mode, data, market, exact, base) };
}
export async function readTask(
  id: string,
  args: Request,
): Promise<ProviderResult> {
  if (!/^[a-f\d-]{36}$/i.test(id))
    throw new ShoppingError("Invalid stored search identifier.", 500);
  const task = await dataForSeo(paths[args.mode] + "/task_get/advanced/" + id);
  if ([20100, 40601, 40602].includes(Number(task.status_code)))
    return { taskId: id };
  if (task.status_code === 40102) return { offers: [] };
  if (task.status_code !== 20000)
    throw new ShoppingError(
      "Google Shopping could not finish this search.",
      502,
    );
  return {
    offers: normalize(
      "dataforseo",
      args.mode,
      rows(task.result)[0],
      args.market,
      false,
      args.base,
    ),
  };
}

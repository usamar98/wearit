"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import Image from "next/image";
import Link from "./WorkspaceNavLink";
import { assetUrl, isCampaignPhoto, type Asset } from "@/lib/brands/content";
import { workspaceHref } from "@/lib/brands/merchant-journey";
import { ratios, reframeRatios } from "@/lib/brands/fal-contract";
import { advancedTool, advancedTools, type AdvancedTool } from "@/lib/brands/advanced-tools";
import { getProfile } from "./GenerationStudioExtras";
import { useAdvancedStudioJobs, type StudioPricing } from "./useAdvancedStudioJobs";
import { AdScript, ModelTraits, MotionReferenceUpload, OutfitProducts, type StudioProduct } from "./AdvancedStudioFields";
import { AdvancedStudioResults } from "./AdvancedStudioResults";
import { AdResizer } from "./AdResizer";
import base from "./GenerationStudio.module.css";
import styles from "./advanced-studio.module.css";

type Props = {
  workspaceId: string;
  products: StudioProduct[];
  assets: Asset[];
  initialTool?: string;
  initialProductId?: string;
  initialSourceId?: string;
  campaignId?: string;
  pricing?: StudioPricing;
  canEdit: boolean;
};

const guide = {
  "talking-ad": "Choose an approved photo with a visible face. Write the words you want the presenter to say.",
  "brand-model": "Design an adult synthetic model for your brand. Approve the portrait to reuse it across shoots.",
  outfit: "Dress one model in pieces from your product library.",
  reframe: "Extend the scene around an approved product photo to fit a new placement.",
  "background-remove": "Isolate your garment from an approved photo up to 4 megapixels. Review the edges, then download the transparent PNG.",
  "image-upscale": "Double the width and height of an approved photo up to 1 megapixel. Review fine details such as stitching and logos before approving.",
  "motion-transfer": "Apply movement from a short reference video to an approved on-model photo.",
  "video-upscale": "Enhance an approved product video up to 10 seconds long.",
};
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 5 });

function usableVideo(asset: Asset, min: number) {
  const seconds = asset.metadata?.durationSeconds;
  return asset.approved && asset.kind === "video" && asset.mime === "video/mp4" &&
    (typeof seconds !== "number" || (seconds > 0 && seconds >= min && seconds <= 10));
}

const subscribeToHydration = () => () => {};

function AdvancedStudioForm({ workspaceId, products, assets, tool, initialProductId, initialSourceId, campaignId, pricing, canEdit }: Props & { tool: AdvancedTool }) {
  // A product selection made before React attaches onChange would be lost.
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const key = tool.key;
  const campaign = key === "brand-model" ? undefined : campaignId;
  const studio = useAdvancedStudioJobs(workspaceId, key, campaign, pricing);
  const [uploaded, setUploaded] = useState<Asset[]>([]);
  const allAssets = [...uploaded.filter(item => !assets.some(asset => asset.id === item.id)), ...assets];
  const availableProducts = products.filter(p => p.asset_id);
  const sourceProduct = assets.find(asset => asset.id === initialSourceId)?.metadata?.productId;
  const startingProduct = initialProductId ||
    (initialSourceId && products.find(p => p.asset_id === initialSourceId || p.id === sourceProduct)?.id);
  const [productId, setProduct] = useState(startingProduct ?? availableProducts[0]?.id ?? "");
  const [source, setSource] = useState(initialSourceId ?? "");
  const [motionId, setMotion] = useState("");
  const [extras, setExtras] = useState<string[]>([]);
  const [script, setScript] = useState("");
  const product = availableProducts.find(item => item.id === productId);
  const stills = product ? allAssets.filter(asset => isCampaignPhoto(asset, product, campaign)) : [];
  const clips = allAssets.filter(asset => usableVideo(asset, 0) && asset.metadata?.productId === productId &&
    (!campaign || !asset.metadata.campaignId || asset.metadata.campaignId === campaign));
  const choices = key === "video-upscale" ? clips : stills;
  const preferredPhoto = (key === "talking-ad" || key === "motion-transfer") &&
    choices.find(item => item.kind === "image");
  const selectedSource = source ? choices.find(item => item.id === source) : preferredPhoto || choices[0];
  const needsSource = key !== "outfit" && key !== "brand-model";
  const motionChoices = allAssets.filter(asset => usableVideo(asset, 3));
  const models = allAssets.filter(asset => asset.approved && (asset.kind === "model" ||
    (asset.kind === "image" && asset.metadata?.syntheticModel === true && getProfile(asset))));
  const quote = studio.history.quotes.find(q => q.key === key);
  const video = key === "talking-ad" || key === "motion-transfer" || key === "video-upscale";
  const available = availability();

  function availability() {
    if (key !== "brand-model" && !product) return "Add a product with a photograph to open this tool.";
    if (key === "outfit" && availableProducts.length < 2) return "Add a second product with a photograph to style an outfit.";
    if (needsSource && !selectedSource) return key === "video-upscale"
      ? "Approve a short video for this product to upscale it." : "Choose an approved photograph for this product.";
    return "";
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || available || !quote?.enabled || !quote.credits) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const field = (name: string) => String(values.get(name) ?? "").trim();
    const modelAsset = field("modelAsset");
    const request = {
      workspaceId, model: key, quantity: 1,
      ...(key !== "brand-model" ? { productId, campaignId: campaign } : {
        modelTraits: { name: field("name"), age: field("age"), appearance: field("appearance"), bodyType: field("bodyType"), hair: field("hair") },
      }),
      ...(needsSource && { sourceAssetId: selectedSource?.id }),
      ...(key === "talking-ad" && { script: script.trim(), ratio: "9:16" }),
      ...(key === "outfit" && {
        outfitProductIds: extras, ratio: field("ratio"),
        ...(modelAsset && { modelAssetId: modelAsset }),
      }),
      ...(key === "reframe" && { ratio: field("ratio") }),
      ...(key === "motion-transfer" && { motionAssetId: motionId }),
      rightsConfirmed: values.has("rights"), confirmPremium: quote.premium && values.has("spend"),
      confirmVideo: video && values.has("spend"), confirmCredits: quote.credits, confirmUsd: quote.estimatedUsd,
    };
    if (await studio.submit(request)) {
      for (const input of form.querySelectorAll<HTMLInputElement>("[data-confirm]")) input.checked = false;
    }
  }

  function changeProduct(id: string) {
    setProduct(id); setSource(""); setExtras([]); setScript("");
  }
  const selectedSourceIds = key === "outfit"
    ? [product?.asset_id, ...extras.map(id => availableProducts.find(item => item.id === id)?.asset_id)]
    : needsSource ? [selectedSource?.id, ...(key === "motion-transfer" ? [motionId] : [])] : [];
  const sources = [...new Set(selectedSourceIds)].map(id => allAssets.find(asset => asset.id === id)).filter((asset): asset is Asset => !!asset);
  const submitReady = !available && quote?.enabled && !!quote.credits &&
    (key !== "outfit" || extras.length > 0) && (key !== "motion-transfer" || !!motionId) &&
    (key !== "talking-ad" || (!!script.trim() && script.trim().split(/\s+/).length <= 24));
  const quoteAvailable = quote?.credits != null;
  const isMedia = tool.path === "studio/media-tools";
  return (
    <>
      {isMedia && <nav className={styles.tools} aria-label="Media editing tools">
        {advancedTools.filter(item => item.path === tool.path).map(item => {
          const preserveSource = item.key === key || (key !== "video-upscale" && item.key !== "video-upscale");
          return <Link key={item.key} aria-current={item.key === key ? "page" : undefined} href={workspaceHref(tool.path, workspaceId, {
            tool: item.key, ...(campaign ? { campaign } : {}), ...(productId ? { product: productId } : {}),
            ...(campaign && preserveSource && selectedSource ? { source: selectedSource.id } : {}),
          })}>{item.label}</Link>;
        })}
      </nav>}
      {isMedia && <details className={base.panel}>
        <summary>Crop, resize or compress a campaign photo</summary>
        <AdResizer library={stills.map(asset => ({ name: asset.name, url: assetUrl(workspaceId, asset.id) + "&download=1" }))} />
      </details>}
      <div className={base.studio}>
        <div>
          <form className={base.panel} onSubmit={submit} onChange={() => studio.selectJob("")}>
            <h2>{tool.label}</h2>
            <p>{guide[key]}</p>
            <fieldset className={base.controls} disabled={!hydrated || studio.busy || !canEdit}>
              <div className={styles.fields}>
                {key !== "brand-model" && <label>{key === "outfit" ? "Primary product" : "Product"}
                  <select value={productId} onChange={e => changeProduct(e.target.value)} disabled={!!(campaign && initialProductId)} required>
                    {!availableProducts.length && <option value="">Add a product photograph first</option>}
                    {availableProducts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>}
                {needsSource && <label>{key === "video-upscale" ? "Approved product video" : "Approved starting photo"}
                  <select value={selectedSource?.id ?? ""} onChange={e => setSource(e.target.value)} required>
                    {(!choices.length || !selectedSource) && <option value="">Choose an approved {key === "video-upscale" ? "video" : "photo"}</option>}
                    {choices.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>}
                {key === "talking-ad" && <AdScript product={product} value={script} onChange={text => { setScript(text); studio.selectJob(""); }} />}
                {key === "brand-model" && <ModelTraits />}
                {key === "outfit" && <OutfitProducts workspace={workspaceId} products={availableProducts.filter(item => item.id !== productId)}
                  selected={extras} onSelect={setExtras} models={models} />}
                {(key === "reframe" || key === "outfit") && <label>Output aspect ratio
                  <select name="ratio" defaultValue={key === "reframe" ? "9:16" : "4:5"}>
                    {(key === "reframe" ? reframeRatios : ratios).map(r => <option key={r}>{r}</option>)}
                  </select>
                </label>}
                {key === "motion-transfer" && <>
                  <label>Reference video<select required value={motionId} onChange={e => setMotion(e.target.value)}>
                    <option value="">Choose a 3–10 second reference</option>
                    {motionChoices.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select></label>
                  <MotionReferenceUpload workspace={workspaceId} onUpload={asset => { setUploaded(old => [asset, ...old]); setMotion(asset.id); }} />
                </>}
                {key === "video-upscale" && <p className={styles.helper}>Output target · 4K, 30 fps</p>}
              </div>
              {available && <p className={styles.notice}>{available}{" "}
                <Link href={workspaceHref(!product || key === "outfit" ? "products" : key === "video-upscale" ? "studio/video-ads" : "studio/photography", workspaceId,
                  campaign && product ? { campaign } : {})}>{!product || key === "outfit" ? "Open products" : key === "video-upscale" ? "Open video studio" : "Open photography"}</Link>
              </p>}
              <div className={base.cost} aria-live="polite">
                <strong>{quoteAvailable ? studio.history.complimentary ? "Complimentary generation" : `${quote.credits} generation credits`
                  : studio.loading ? "Loading quote…" : "Quote unavailable"}</strong>
                {quoteAvailable && <span>{key === "motion-transfer" || key === "video-upscale" || key === "image-upscale" ? "Maximum provider estimate" : "Estimated provider cost"} · {money.format(quote.estimatedUsd)}</span>}
                {!quote?.enabled && quote?.reason && <span>{quote.reason}</span>}
              </div>
              {!!quote?.enabled && <div className={base.checks} key={[key, productId, source, motionId, extras.join(), quote.credits, quote.estimatedUsd].join("/")}>
                <label><input required data-confirm type="checkbox" name="rights" />{key === "brand-model"
                  ? "I authorize generating this synthetic model for commercial use." : key === "talking-ad"
                  ? "I have permission to use this person’s likeness and generate speech for this ad."
                  : "I have permission to send these assets to fal for commercial use, including any person’s likeness."}</label>
                <label><input required data-confirm type="checkbox" name="spend" />{studio.history.complimentary
                  ? "Generate one output at the provider estimate shown." : `Generate one output using ${quote.credits} credits.`}</label>
              </div>}
              {studio.error && <p className={base.error} role="alert">{studio.error}</p>}
              <button className={base.primary} disabled={!submitReady || studio.busy}>{studio.busy ? "Working…" : tool.action}</button>
            </fieldset>
          </form>
          {key === "brand-model" && models.length > 0 && (
            <section className={styles.saved}>
              <h2>Saved model references</h2>
              <ul>{models.map(asset => <li key={asset.id}>
                <Image unoptimized width={54} height={68} src={assetUrl(workspaceId, asset.id)} alt="" />
                <span>{getProfile(asset)?.name ?? asset.name}</span>
                <Link href={workspaceHref("studio/photography", workspaceId, { model: asset.id })}>Use in photography</Link>
              </li>)}</ul>
            </section>
          )}
        </div>
        <AdvancedStudioResults workspace={workspaceId} tool={tool} studio={studio} sources={sources} assets={allAssets} canEdit={canEdit} />
      </div>
    </>
  );
}

export default function AdvancedStudio(props: Props) {
  const tool = advancedTool(props.initialTool);
  return <AdvancedStudioForm key={[props.workspaceId, props.campaignId, props.initialProductId, props.initialSourceId, tool.key].join("/")} {...props} tool={tool} />;
}

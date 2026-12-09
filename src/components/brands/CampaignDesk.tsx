"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Aperture, ArrowRight, Check, Clapperboard, Film, GalleryHorizontalEnd, Hand, Image as ImageIcon,
  Box, Camera, MapPin, Megaphone, Mic, Mountain, Pencil, Plus, Scan, Shirt, ShoppingBag,
  Sofa, Sparkles, Sun, Upload, UserRound, Video, Warehouse, X, type LucideIcon,
} from "lucide-react";
import { assetUrl, defaultBrief, objectives, type Asset, type Brief, type Kit, type Product } from "@/lib/brands/content";
import { saveCampaignDesk, type CampaignDeskChoices } from "@/lib/brands/campaign-desk";
import { deskFormatLabels, deskGenerationEstimate, isDeskVideo } from "@/lib/brands/campaign-desk-options";
import { fashionFilmDuration } from "@/lib/brands/fashion-film";
import { profileSchema, type StudioQuote } from "@/lib/brands/fal-contract";
import { motionLibrary, type MotionName } from "@/lib/brands/motion-presets";
import { MerchantProductImport } from "./MerchantProductImport";
import { campaignDeskPreviews, type HookPreview, type LocationPreview } from "@/lib/brands/campaign-desk-previews";
import { useWorkspaceRouter } from "./WorkspaceTransition";
import { useHydrated } from "./useHydrated";
import styles from "./CampaignDesk.module.css";

type Format = CampaignDeskChoices["format"];
type Ratio = CampaignDeskChoices["ratio"];
type Picker = "format" | "product" | "model" | "hook" | "location";
type PickedAsset = { assetId: string; name: string; productId?: string };
type Choice = { value: string; label: string; detail: string; icon: LucideIcon; preview?: string };
type Props = {
  workspace: string;
  kit: Kit;
  products: Pick<Product, "id" | "name" | "asset_id">[];
  assets: Asset[];
  entry?: "url" | "upload";
  initialFormat?: Format;
  initialProductUrl?: string;
  pricing?: { quotes: StudioQuote[]; complimentary?: boolean; generationCredits?: number };
};

const formats: { value: Format; detail: string; icon: LucideIcon }[] = [
  { value: "creator", detail: "An on-camera try-on from your brief.", icon: Video },
  { value: "outfit-reveal", detail: "Pull back from a detail to the full look.", icon: Shirt },
  { value: "talking-creator", detail: "A 15-second introduction with spoken audio.", icon: Mic },
  { value: "styling-demo", detail: "Demonstrate one way to style the garment.", icon: Hand },
  { value: "runway", detail: "Follow the garment in motion.", icon: Film },
  { value: "editorial", detail: "Move from a posed look to a fabric detail.", icon: Clapperboard },
  { value: "showcase", detail: "Show the construction and finish of one piece.", icon: Scan },
  { value: "image", detail: "A single editable campaign graphic.", icon: ImageIcon },
  { value: "carousel", detail: "A sequence of editable ad cards.", icon: GalleryHorizontalEnd },
  { value: "photography", detail: "A new photograph of your product.", icon: Aperture },
];
const hookCards = [
  { id: "fabric-first", value: "Start with a close-up of the fabric, then reveal the whole garment.", label: "Fabric first", detail: "Open tight on the texture.", icon: Scan },
  { id: "first-turn", value: "Begin with the model turning to reveal the full silhouette.", label: "The first turn", detail: "Reveal the fit with movement.", icon: Film },
  { id: "in-hand", value: "Open on the product in hand, then transition to the styled outfit.", label: "In hand to on-model", detail: "Introduce the piece before the look.", icon: Hand },
  { id: "detail-reveal", value: "Open with one striking design detail of the garment.", label: "Detail reveal", detail: "Lead with a cut, cuff or closure.", icon: Sparkles },
] satisfies (Choice & { id: HookPreview })[];
const locationCards = [
  { id: "daylight-studio", value: "In a daylight studio with a seamless neutral backdrop.", label: "Daylight studio", detail: "A clean backdrop and soft shadows.", icon: Sun },
  { id: "city-street", value: "On a city sidewalk in natural light.", label: "City street", detail: "An urban setting with daylight.", icon: MapPin },
  { id: "dressing-room", value: "In a lived-in dressing room with a full-length mirror.", label: "Dressing room", detail: "An intimate, creator-style setting.", icon: Sofa },
  { id: "boutique", value: "Inside a minimal boutique showroom.", label: "Boutique", detail: "An open, carefully styled retail space.", icon: ShoppingBag },
  { id: "open-landscape", value: "At an outdoor overlook with open sky.", label: "Open landscape", detail: "Natural light and an open horizon.", icon: Mountain },
  { id: "window-lit-loft", value: "In a loft with tall windows and concrete floors.", label: "Window-lit loft", detail: "Industrial textures and side lighting.", icon: Warehouse },
] satisfies (Choice & { id: LocationPreview })[];
const hooks = hookCards.map(card => ({ ...card, preview: campaignDeskPreviews.hooks[card.id] }));
const locations = locationCards.map(card => ({ ...card, preview: campaignDeskPreviews.locations[card.id] }));
const titles: Record<Picker, string> = {
  format: "Choose a campaign format", model: "Choose a model", product: "Choose a product",
  hook: "Choose an opening hook", location: "Choose a location",
};
const ratioNames: Record<Ratio, string> = { "9:16": "9:16 · Vertical", "16:9": "16:9 · Wide", "1:1": "1:1 · Square", "4:5": "4:5 · Portrait" };
const durations = Array.from({ length: 26 }, (_, index) => index + 5);
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });

function outputRatios(format: Format): Ratio[] {
  if (isDeskVideo(format)) return ["9:16", "16:9"];
  if (format === "photography") return ["4:5", "1:1", "9:16", "16:9"];
  return ["4:5", "1:1", "9:16"];
}

export default function CampaignDesk({ workspace, kit, products, assets, entry, initialFormat = "creator", initialProductUrl, pricing }: Props) {
  const router = useWorkspaceRouter();
  const hydrated = useHydrated();
  const [choices, setChoices] = useState<CampaignDeskChoices>({
    format: initialFormat, prompt: "", hook: "", location: "", ratio: outputRatios(initialFormat)[0],
    duration: initialFormat === "talking-creator" ? fashionFilmDuration : 10,
    ...(initialFormat === "talking-creator" && { studioModel: true }),
  });
  const [brief, setBrief] = useState<Pick<Brief, "objective" | "cta">>({ objective: defaultBrief.objective, cta: kit.cta || defaultBrief.cta });
  const [product, setProduct] = useState<PickedAsset>();
  const [model, setModel] = useState<PickedAsset>();
  const [uploads, setUploads] = useState<Asset[]>([]);
  const [picker, setPicker] = useState<Picker>(entry ? "product" : "format");
  const [importOpen, setImportOpen] = useState(entry === "url");
  const [file, setFile] = useState<File>();
  const [filePreview, setFilePreview] = useState("");
  const [query, setQuery] = useState("");
  const [visibleAssets, setVisibleAssets] = useState(12);
  const [uploadName, setUploadName] = useState("");
  const [rights, setRights] = useState(false);
  const [custom, setCustom] = useState("");
  const [uploading, setUploading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pickerError, setPickerError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const fileControl = useRef<HTMLInputElement>(null);
  const uploadLock = useRef(false);
  const saveLock = useRef(false);
  const draft = useRef<{ key: string; campaignId: string; productId: string } | null>(null);
  const chosen = formats.find(item => item.value === choices.format) ?? { value: "intro" as const, icon: Mic };
  const FormatIcon = chosen.icon;
  const coverAsset = product ?? model;
  const cover = coverAsset ? assetUrl(workspace, coverAsset.assetId) : campaignDeskPreviews.formats[choices.format];
  const { productOptions, modelOptions } = useMemo(() => {
    const catalog: PickedAsset[] = products.flatMap(item => item.asset_id ? [{ assetId: item.asset_id, productId: item.id, name: item.name }] : []);
    const catalogPhotos = new Set(catalog.map(item => item.assetId));
    const models: PickedAsset[] = [];
    const seen = new Set<string>();
    for (const asset of [...uploads, ...assets]) {
      if (!asset.approved || !asset.mime.startsWith("image/") || seen.has(asset.id)) continue;
      seen.add(asset.id);
      const option = { name: asset.name, assetId: asset.id };
      if (asset.kind === "product" && !catalogPhotos.has(asset.id)) catalog.push({ ...option,
        productId: typeof asset.metadata?.merchantProductId === "string" ? asset.metadata.merchantProductId : undefined });
      if (asset.kind === "model" || (asset.kind === "image" && asset.metadata?.syntheticModel === true &&
          profileSchema.safeParse(asset.metadata.modelProfile).success)) models.push(option);
    }
    return { productOptions: catalog, modelOptions: models };
  }, [products, uploads, assets]);
  const isAssetPicker = picker === "model" || picker === "product";
  const assetOptions = picker === "model" ? modelOptions : productOptions;
  const matchingAssets = assetOptions.filter(asset => asset.name.toLowerCase().includes(query.trim().toLowerCase()));
  const directionOptions = picker === "hook" ? hooks : locations;

  useEffect(() => () => { if (filePreview) URL.revokeObjectURL(filePreview); }, [filePreview]);
  useEffect(() => {
    if (entry && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [entry]);

  function openPicker(next: Picker) {
    if (saveLock.current) return;
    setPicker(next);
    setImportOpen(false);
    setPickerError("");
    setFile(undefined);
    setFilePreview("");
    setQuery("");
    setVisibleAssets(12);
    setRights(false);
    setUploadName("");
    setCustom("");
    if (fileControl.current) fileControl.current.value = "";
    dialog.current?.showModal();
  }

  function selectAsset(kind: "product" | "model", asset?: PickedAsset) {
    if (kind === "product") setProduct(asset);
    else {
      setModel(asset);
      setChoices(previous => ({ ...previous, studioModel: undefined }));
    }
    setError("");
    dialog.current?.close();
  }

  function selectFormat(format: Format) {
    setChoices(previous => {
      const ratios = outputRatios(format);
      return { ...previous, format, ratio: ratios.includes(previous.ratio) ? previous.ratio : ratios[0],
        ...(format === "talking-creator" && { duration: fashionFilmDuration, studioModel: model ? undefined : true, motion: undefined }) };
    });
    dialog.current?.close();
  }

  function selectDirection(value: string) {
    if (picker !== "hook" && picker !== "location") return;
    setChoices(previous => ({ ...previous, [picker]: value.trim() }));
    dialog.current?.close();
  }

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (uploadLock.current || !isAssetPicker || !file) return;
    if (!rights || !uploadName.trim()) return;
    uploadLock.current = true;
    setUploading(true);
    setPickerError("");
    try {
      const body = new FormData();
      body.set("file", file); body.set("kind", picker); body.set("name", uploadName.trim()); body.set("permission", "yes");
      const response = await fetch("/api/brands/assets?workspace=" + encodeURIComponent(workspace), { method: "POST", body });
      const saved = await response.json();
      if (!response.ok || !saved.id || !saved.approved) throw new Error(saved.error || "The photograph could not be saved.");
      setUploads(items => [saved, ...items]);
      selectAsset(picker, { name: saved.name, assetId: saved.id });
    } catch (cause) {
      setPickerError(cause instanceof Error ? cause.message : "Upload failed. Try again.");
    } finally {
      uploadLock.current = false;
      setUploading(false);
    }
  }

  async function createCampaign() {
    if (saveLock.current) return;
    if (!product) { openPicker("product"); return; }
    if (!brief.cta.trim()) { setError("Add a call to action in your creative brief."); return; }
    const open = router.afterSave();
    const setup = { ...choices, modelId: model?.assetId };
    const key = JSON.stringify([workspace, product, setup, brief]);
    if (draft.current?.key !== key) {
      draft.current = { key, campaignId: crypto.randomUUID(), productId: product.productId || crypto.randomUUID() };
    }
    saveLock.current = true;
    setSaving(true);
    setError("");
    try {
      const href = await saveCampaignDesk({ workspace, kit, campaignId: draft.current.campaignId,
        productId: draft.current.productId, existingProduct: Boolean(product.productId), assetId: product.assetId,
        productName: product.name, choices: setup, briefEdits: { ...brief, cta: brief.cta.trim() } });
      open(href);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The campaign could not be saved. Try again.");
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  const hook = hooks.find(item => item.value === choices.hook);
  const location = locations.find(item => item.value === choices.location);
  const tiles = [
    { key: "product", label: "Product", value: product?.name || "Choose a garment", icon: Shirt, preview: product && assetUrl(workspace, product.assetId), selected: !!product },
    { key: "model", label: "Model", value: model?.name || (choices.studioModel ? "Studio model" : "Use source photo"), icon: UserRound,
      preview: model ? assetUrl(workspace, model.assetId) : choices.studioModel ? "/home-studio/ivory-blazer-model.webp" : undefined, selected: !!model || !!choices.studioModel },
    { key: "hook", label: "Opening hook", value: hook?.label || choices.hook || "Optional", icon: Megaphone, preview: hook?.preview, selected: !!choices.hook },
    { key: "location", label: "Location", value: location?.label || choices.location || "Optional", icon: MapPin, preview: location?.preview, selected: !!choices.location },
  ] as const;
  const video = isDeskVideo(choices.format);
  const sourceFraming = choices.format === "talking-creator" && !model && !choices.studioModel;
  const output = video ? `${choices.duration}s MP4${choices.format === "talking-creator" ? " with speech" : ""}`
    : choices.format === "photography" ? "1 product photograph · JPEG" : choices.format === "image" ? "Editable ad · PNG or JPEG" : "Carousel · downloadable cards";
  const estimate = deskGenerationEstimate({ ...choices, modelId: model?.assetId }, pricing?.quotes ?? []);
  const estimateKnown = estimate.every(step => step.quote && step.quote.credits != null);
  const usd = estimate.reduce((sum, step) => sum + (step.quote?.estimatedUsd ?? 0), 0);
  const credits = pricing?.complimentary ? 0 : estimate.reduce((sum, step) => sum + (step.quote?.credits ?? 0), 0);
  const issue = estimate.find(step => step.quote && !step.quote.enabled)?.quote?.reason ??
    (estimateKnown && pricing?.generationCredits != null && credits > pricing.generationCredits
      ? "This campaign needs more generation credits than the workspace balance." : null);
  const acquiring = uploading || importing;

  return <section className={styles.desk} aria-label="Campaign desk">
    <div className={styles.brief}>
      <header className={styles.formatBar}>
        {cover && <span className={styles.cover} aria-hidden="true">
          <Image unoptimized src={cover} width={760} height={200} alt="" />
        </span>}
        <span className={styles.formatMark}><FormatIcon aria-hidden="true" size={27} /></span>
        <div className={styles.formatText}><small>Campaign format</small><h2>{deskFormatLabels[chosen.value]}</h2></div>
        <button type="button" className={styles.change} disabled={!hydrated || saving}
          aria-label="Change campaign format" aria-haspopup="dialog" onClick={() => openPicker("format")}>
          <Pencil size={14} aria-hidden="true" />Change format
        </button>
      </header>
      <div className={styles.spread}>
      <div className={styles.body}>
        <div className={styles.tiles}>
          {tiles.map(tile => <button type="button" key={tile.key} className={styles.tile} disabled={!hydrated || saving}
            aria-label={titles[tile.key] + (tile.selected ? ", " + tile.value : "")} aria-haspopup="dialog" onClick={() => openPicker(tile.key)}>
            <span className={styles.tileArt}>
              {tile.preview ?
                <Image unoptimized className={styles.tileImage} src={tile.preview} alt="" width={280} height={140} /> :
                <tile.icon aria-hidden="true" />}
            </span>
            <span className={styles.tileBody}><strong>{tile.label}</strong><small>{tile.value}</small></span>
            {tile.selected ? <Check className={styles.tilePlus} size={15} aria-hidden="true" /> : <Plus className={styles.tilePlus} size={15} aria-hidden="true" />}
          </button>)}
        </div>
        <details className={styles.advanced}>
          <summary>Creative brief and settings</summary>
          <div className={styles.advancedBody}>
          <div className={styles.briefFields}>
            <label className={styles.setting}>Campaign goal<select value={brief.objective} disabled={!hydrated || saving}
              onChange={event => setBrief({ ...brief, objective: event.target.value as Brief["objective"] })}>
              {objectives.map(value => <option key={value}>{value}</option>)}
            </select></label>
            <label className={styles.setting}>Call to action<input maxLength={160} value={brief.cta} disabled={!hydrated || saving}
              onChange={event => setBrief({ ...brief, cta: event.target.value })} /></label>
          </div>
        <label className={styles.directions}><span>Creative prompt <span className={styles.muted}>(optional)</span></span>
          <textarea maxLength={600} rows={2} disabled={!hydrated || saving} value={choices.prompt}
            placeholder="Describe the shot, the mood or a detail of the garment to feature."
            onChange={event => setChoices({ ...choices, prompt: event.target.value })} />
        </label>
        <div className={styles.settings}>
          {!sourceFraming && <label className={styles.setting}>Aspect ratio<select disabled={!hydrated || saving} value={choices.ratio}
            onChange={event => setChoices({ ...choices, ratio: event.target.value as Ratio })}>
            {outputRatios(choices.format).map(ratio => <option key={ratio} value={ratio}>{ratioNames[ratio]}</option>)}
          </select></label>}
          {video && choices.format !== "talking-creator" && <label className={styles.setting}>Duration<select
            disabled={!hydrated || saving} value={choices.duration}
            onChange={event => setChoices({ ...choices, duration: Number(event.target.value) })}>
            {durations.map(seconds => <option key={seconds} value={seconds}>{seconds} seconds</option>)}
          </select></label>}
          {video && choices.format !== "talking-creator" && <label className={styles.setting}>Motion<select
            value={choices.motion ?? ""} disabled={!hydrated || saving}
            onChange={event => setChoices({ ...choices, motion: (event.target.value || undefined) as MotionName | undefined })}>
            <option value="">Use format direction</option>
            {motionLibrary.map(item => <option key={item.name}>{item.name}</option>)}
          </select></label>}
        </div>
          </div>
        </details>
        {error && <p role="alert" className={styles.error}>{error}</p>}
      </div>
      <aside aria-label="Campaign preview" className={styles.preview}>
        <h3>Campaign preview</h3>
        {cover && <figure className={styles.proof}>
          <Image unoptimized src={cover} width={420} height={260} alt={product ? product.name : model ? model.name : "WearBrief studio framing reference"} />
          <figcaption>{product ? "Your starting photo" : model ? "Model reference" : "Sample framing"}</figcaption>
        </figure>}
        <strong>{product?.name || "Choose your product"}</strong>
        <span>{output} · {sourceFraming ? "Source photo framing" : choices.ratio}</span>
        <p>{[brief.objective, brief.cta].filter(Boolean).join(" · ")}</p>
        {(choices.hook || choices.location || choices.motion) && <p>
          {[hook?.label || choices.hook, location?.label || choices.location, choices.motion].filter(Boolean).join(" · ")}
        </p>}
        <div className={styles.estimate} aria-live="polite">
          <strong>{estimateKnown ? `${credits} generation credit${credits === 1 ? "" : "s"} · ${currency.format(usd)}` : "Generation quote unavailable"}</strong>
          <span>{estimate.length === 0 ? "Editing uses the selected photo." :
            "Estimated provider cost for " + estimate.map(step => step.label.toLowerCase()).join(" + ") + "."}</span>
          {issue && <span>{issue} You can still save your brief.</span>}
        </div>
        <button type="button" className={styles.run} disabled={!hydrated || saving} onClick={createCampaign}>
          {saving ? "Saving campaign…" : "Create campaign"}<ArrowRight size={16} aria-hidden="true" />
        </button>
        <small>Saving the brief is free. Confirm generation in the studio.</small>
      </aside>
      </div>
    </div>
    <dialog className={styles.dialog} ref={dialog} aria-labelledby="campaign-picker-title"
      onClose={() => setImportOpen(false)}
      onCancel={event => { if (uploadLock.current || importing) event.preventDefault(); }}>
      <header className={styles.dialogHeader}><h2 id="campaign-picker-title">{titles[picker]}</h2>
        <button type="button" className={styles.close} aria-label="Close picker" disabled={acquiring} onClick={() => dialog.current?.close()}>
          <X aria-hidden="true" size={17} />
        </button></header>
      {picker === "format" && <div className={styles.choices}>
        {formats.map(item => <button key={item.value} type="button" className={styles.choice}
          aria-pressed={choices.format === item.value} onClick={() => selectFormat(item.value)}>
          {campaignDeskPreviews.formats[item.value]
            ? <Image src={campaignDeskPreviews.formats[item.value]!} unoptimized width={185} height={94} alt="" />
            : <span className={styles.choiceIcon}><item.icon size={17} aria-hidden="true" /></span>}
          <strong>{deskFormatLabels[item.value]}</strong><small>{item.detail}</small>
        </button>)}
        <button type="button" className={styles.unavailable} disabled>
          <Box size={19} aria-hidden="true" /><strong>Unboxing</strong>
          <small>Unavailable until the studio supports a packaging reference.</small>
        </button>
      </div>}
      {isAssetPicker && <>
        {picker === "product" && importOpen && !file && <div className={styles.import}>
          <MerchantProductImport workspace={workspace} initialUrl={initialProductUrl} disabled={uploading || saving} onBusyChange={setImporting}
            onImport={(asset, productId) => {
              setUploads(items => [{ ...asset, metadata: { ...asset.metadata, merchantProductId: productId } }, ...items]);
              selectAsset("product", { name: asset.name, assetId: asset.id, productId });
            }} />
        </div>}
        {!file && assetOptions.length > 8 && <label className={styles.librarySearch}>
          Search {picker === "model" ? "models" : "products"}
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
        </label>}
        {!file && <div className={styles.choices}>
          <button className={styles.choice} type="button" disabled={acquiring} onClick={() => fileControl.current?.click()}>
            <span className={styles.choiceIcon}><Upload size={17} aria-hidden="true" /></span>
            <strong>Upload {picker === "model" ? "a model" : "a product"}</strong><small>JPG, PNG or WebP · Up to 3 MB</small>
          </button>
          {picker === "product" && <button className={styles.choice} type="button" aria-expanded={importOpen} disabled={acquiring}
            onClick={() => setImportOpen(!importOpen)}>
            <span className={styles.choiceIcon}><ShoppingBag size={17} aria-hidden="true" /></span>
            <strong>Import a product URL</strong><small>Your authorized merchant page</small>
          </button>}
          {picker === "model" && <>
            <button type="button" className={styles.choice} aria-pressed={!model && !choices.studioModel} onClick={() => selectAsset("model")}>
              <span className={styles.choiceIcon}><Camera size={17} aria-hidden="true" /></span>
              <strong>Use the source photo</strong><small>Keep the person or garment in your photograph.</small>
            </button>
            <button type="button" className={styles.choice} aria-pressed={!!choices.studioModel}
              onClick={() => { setModel(undefined); setChoices(previous => ({ ...previous, studioModel: true })); dialog.current?.close(); }}>
              <Image unoptimized src="/home-studio/ivory-blazer-model.webp" width={185} height={94} alt="Example on-model styling" />
              <strong>Studio model</strong><small>Create and approve a synthetic on-model photograph.</small>
            </button>
          </>}
          {matchingAssets.slice(0, visibleAssets).map(asset => <button type="button" key={asset.productId || asset.assetId}
            className={styles.choice} disabled={acquiring} aria-pressed={picker === "model" ? model?.assetId === asset.assetId :
              product?.assetId === asset.assetId && product?.productId === asset.productId}
            onClick={() => selectAsset(picker, asset)}>
            <Image unoptimized src={assetUrl(workspace, asset.assetId)} alt="" width={185} height={94} />
            <strong>{asset.name}</strong>
          </button>)}
        </div>}
        {!file && matchingAssets.length > visibleAssets && <div className={styles.pickerFoot}>
          <button type="button" className={styles.clear} onClick={() => setVisibleAssets(count => count + 12)}>Show more {picker === "model" ? "models" : "products"}</button>
        </div>}
        <form className={styles.upload} onSubmit={upload}>
          <input hidden type="file" ref={fileControl} aria-label={picker === "model" ? "Model photograph" : "Product photograph"}
            accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={event => {
              const next = event.target.files?.[0];
              if (!next) return;
              if (!next.size || next.size > 3 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(next.type)) {
                setPickerError("Choose a JPG, PNG or WebP up to 3 MB."); event.target.value = ""; return;
              }
              setImportOpen(false); setFile(next); setFilePreview(URL.createObjectURL(next)); setRights(false); setPickerError("");
              setUploadName(next?.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 120) || "");
            }} />
          {file && <>
            <div className={styles.uploadPreview}>
              <Image unoptimized src={filePreview} alt="Selected photograph" width={105} height={105} />
              <div><strong>{file.name}</strong><button type="button" className={styles.clear} disabled={uploading}
                onClick={() => fileControl.current?.click()}>Choose another file</button></div>
            </div>
            <label>{picker === "model" ? "Model name" : "Product name"}<input type="text" required maxLength={120}
              disabled={uploading} value={uploadName} onChange={event => setUploadName(event.target.value)} /></label>
            <label className={styles.rights}><input type="checkbox" required checked={rights} disabled={uploading}
              onChange={event => setRights(event.target.checked)} />I have commercial rights to this photo and permission from anyone pictured.</label>
            <button className={styles.confirm} disabled={uploading || !rights || !uploadName.trim()} type="submit">
              {uploading ? "Uploading…" : "Use this photo"}<Check size={15} aria-hidden="true" />
            </button>
          </>}
        </form>
        {picker === "model" && (model || choices.studioModel) && <div className={styles.pickerFoot}>
          <button type="button" disabled={uploading} className={styles.clear} onClick={() => selectAsset("model")}>Clear model</button>
        </div>}
      </>}
      {(picker === "hook" || picker === "location") && <>
        <div className={styles.choices}>{directionOptions.map(item =>
          <button key={item.value} type="button" className={styles.choice} aria-pressed={choices[picker] === item.value} onClick={() => selectDirection(item.value)}>
            {item.preview ? <Image unoptimized src={item.preview} width={185} height={94} alt="" /> :
              <span className={styles.choiceIcon}><item.icon size={17} aria-hidden="true" /></span>}
            <strong>{item.label}</strong><small>{item.detail}</small>
          </button>)}</div>
        <form className={styles.custom} onSubmit={event => { event.preventDefault(); if (custom.trim()) selectDirection(custom); }}>
          <label>{picker === "hook" ? "Write your own hook" : "Describe your own location"}
            <input type="text" value={custom} maxLength={160} onChange={event => setCustom(event.target.value)} /></label>
          <button type="submit" className={styles.confirm} disabled={!custom.trim()}>Use {picker}</button>
        </form>
        {choices[picker] && <div className={styles.pickerFoot}>
          <button type="button" className={styles.clear} onClick={() => selectDirection("")}>Clear {picker}</button>
        </div>}
      </>}
      {pickerError && <p className={styles.error} role="alert">{pickerError}</p>}
    </dialog>
  </section>;
}

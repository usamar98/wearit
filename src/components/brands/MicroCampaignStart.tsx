"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link2, Upload } from "lucide-react";
import { assetUrl, defaultBrief, type Asset, type Kit } from "@/lib/brands/content";
import { saveWorkspace, workspaceHref } from "@/lib/brands/merchant-journey";
import { isMicroLook } from "@/lib/brands/micro-look";
import { MerchantProductImport } from "./MerchantProductImport";
import { studioRequest } from "./useAdvancedStudioJobs";
import { useMicroGeneration } from "./useMicroGeneration";
import { useWorkspaceRouter } from "./WorkspaceTransition";
import styles from "./MicroCampaignStart.module.css";

type Product = { id: string; name: string; asset_id: string | null };
type StartProps = {
  workspace: string;
  canEdit: boolean;
  campaign?: string;
  product?: Product | null;
  kit?: Kit;
  assets?: Asset[];
};
type Selection = { workspace: string; asset: Asset; campaignId: string; productId: string; savedProduct: boolean };

function Intake({ workspace, canEdit, campaign, product, kit }: StartProps) {
  const router = useRouter();
  const navigation = useWorkspaceRouter();
  const [mode, setMode] = useState<"url" | "photo">("url");
  const [file, setFile] = useState<File>();
  const [name, setName] = useState("");
  const [permission, setPermission] = useState(false);
  const [preview, setPreview] = useState("");
  const [selection, setSelection] = useState<Selection>();
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const resolvedWorkspace = useRef(workspace);
  const returning = Boolean(campaign && product);
  const disabled = !canEdit || busy || importing;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function chooseFile(next?: File) {
    setFile(next);
    setPreview(next ? URL.createObjectURL(next) : "");
    setError("");
    if (next && !name) setName((product?.name || next.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ")).slice(0, 120));
  }

  async function ensureWorkspace() {
    if (!resolvedWorkspace.current) {
      const result = await saveWorkspace({ action: "ensureFirstWorkspace" });
      resolvedWorkspace.current = result.id;
    }
    return resolvedWorkspace.current;
  }

  async function save(selection: Selection) {
    const navigate = navigation.afterSave();
    if (campaign && product) {
      await saveWorkspace({ action: "attachProductPhoto", workspace: selection.workspace, campaign, asset: selection.asset.id });
      router.refresh();
      return;
    }
    const result = await saveWorkspace({
      action: "deskCampaign", workspace: selection.workspace, campaign: selection.campaignId,
      product: selection.productId, asset: selection.asset.id, name: selection.asset.name.slice(0, 120),
      existingProduct: selection.savedProduct,
      brief: {
        ...defaultBrief, style: "On-model", outputs: ["Static ad", "Carousel", "Video"],
        cta: kit?.cta || defaultBrief.cta, voice: kit?.voice || "", audience: kit?.audience || "",
        desk: { format: "photography", studioModel: true, hook: "", location: "", prompt: "", ratio: "4:5", duration: 5 },
      },
    });
    navigate(workspaceHref("dashboard", selection.workspace, { campaign: result.id }));
  }

  async function persist(getSelection: () => Promise<Selection>) {
    if (lock.current || !canEdit) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const item = await getSelection();
      setSelection(item);
      await save(item);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save this product. Try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file || !name.trim() || !permission) return;
    if (file.size > 3 * 1024 * 1024) { setError("Choose a product photo up to 3 MB."); return; }
    await persist(async () => {
      const target = await ensureWorkspace();
      const body = new FormData();
      body.set("file", file); body.set("kind", "product"); body.set("permission", "yes");
      body.set("name", name.trim());
      const asset = await studioRequest<Asset>("/api/brands/assets?workspace=" + encodeURIComponent(target), { method: "POST", body });
      return { workspace: target, asset, savedProduct: false, productId: crypto.randomUUID(), campaignId: crypto.randomUUID() };
    });
  }

  return <section className={styles.panel} aria-labelledby="product-entry-heading">
    <h2 id="product-entry-heading">{returning ? "Add the missing product photo" : "Add your product"}</h2>
    <p>Use a product page from your store or a clear photo of the garment.</p>
    {!canEdit ? <p>Ask a workspace editor to add the product.</p> : <>
      {selection ? <div className={styles.saved} role="status">
        <strong>{selection.asset.name}</strong>
        <span>{busy ? "Opening your campaign…" : "Product photo saved."}</span>
        {error && <button type="button" className={styles.primary} onClick={() => void persist(async () => selection)}>Retry saving campaign</button>}
      </div> : <>
        <div className={styles.switcher} role="group" aria-label="Product source">
          <button type="button" aria-pressed={mode === "url"} disabled={disabled} onClick={() => {setMode("url"); chooseFile(); setPermission(false);}}>
            <Link2 size={16} aria-hidden="true" />Product link
          </button>
          <button type="button" aria-pressed={mode === "photo"} disabled={disabled} onClick={() => {setMode("photo"); setError("");}}>
            <Upload size={16} aria-hidden="true" />Upload photo
          </button>
        </div>
        {mode === "url" ? <MerchantProductImport workspace={workspace} ensureWorkspace={ensureWorkspace}
          disabled={!canEdit || busy} onBusyChange={setImporting}
          onImport={(asset, productId, target) => { void persist(async () => ({
            workspace: target, asset, productId, savedProduct: true, campaignId: crypto.randomUUID(),
          })); }} /> :
          <form className={styles.form} onSubmit={upload} aria-label="Upload a product photo">
            <label className={styles.file}>Product photo
              <input type="file" aria-label="Product photo" accept="image/jpeg,image/png,image/webp" disabled={disabled} required
                onChange={e => chooseFile(e.currentTarget.files?.[0])} />
              <small>JPG, PNG or WebP, up to 3 MB.</small>
            </label>
            {preview && <Image unoptimized src={preview} width={76} height={88} alt="Selected garment" className={styles.thumb} />}
            <label className={styles.field}>Product name
              <input maxLength={120} required value={name} disabled={disabled} onChange={e => setName(e.target.value)} placeholder="e.g. Belted linen blazer" />
            </label>
            <label className={styles.check}><input type="checkbox" checked={permission} disabled={disabled}
              onChange={e => setPermission(e.target.checked)} />I have permission to use this product photo commercially.</label>
            <button type="submit" className={styles.primary} disabled={disabled || !file || !permission || !name.trim()}>
              {busy ? "Saving product…" : "Continue with photo"}
            </button>
          </form>}
      </>}
      {error && <p role="alert">{error}</p>}
    </>}
  </section>;
}

function Look({ workspace, canEdit, campaign, product, assets = [] }: StartProps & {campaign: string; product: Product & {asset_id: string}}) {
  const router = useRouter();
  const studio = useMicroGeneration(workspace, campaign, "standard", product.asset_id);
  const [rights, setRights] = useState(false);
  const [another, setAnother] = useState(false);
  const quote = studio.history.quotes.find(item => item.key === "standard");
  const job = studio.job;
  const savedLook = studio.history.jobs.find(item => item.state === "completed" && item.assetId &&
    item.onModelLook && item.sourceId === product.asset_id && item.campaignId === campaign);
  const existing = assets.find(asset => isMicroLook(asset) && asset.metadata?.productId === product.id &&
    asset.metadata?.campaignId === campaign && asset.approved);
  const resultId = savedLook?.assetId || existing?.id;
  const active = Boolean(job && ["processing","queued","requires_reconciliation"].includes(job.state));
  const result = !active && resultId;
  const askForGeneration = !active && (!result || another);
  const blockedReview = savedLook?.review?.status === "open";
  const locked = !canEdit || studio.busy || studio.loading;

  async function generate(event: FormEvent) {
    event.preventDefault();
    if (!rights || locked || !quote?.enabled || !quote.credits) return;
    const ok = await studio.submit({
      workspaceId: workspace, campaignId: campaign, productId: product.id,
      model: "standard", talent: "Synthetic adult model", style: "On-model",
      composition: "Full-length portrait", ratio: "4:5", rightsConfirmed: true,
      confirmUsd: quote.estimatedUsd, confirmCredits: quote.credits,
    });
    if (ok) { setAnother(false); setRights(false); }
  }

  function approve() {
    if (locked || !resultId || blockedReview) return;
    void studio.action(async () => {
      await studioRequest(assetUrl(workspace, resultId), {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({action:"approve"}),
      });
      await saveWorkspace({action:"selectCampaignPhoto", workspace, campaign, asset:resultId});
      router.refresh();
    });
  }

  return <section className={styles.panel} aria-labelledby="look-heading">
    <h2 id="look-heading">{result ? "Review your on-model look" : "Create your on-model look"}</h2>
    <p>{result ? "Check the color, pattern and silhouette against your original before making the ads." :
      "Create a studio portrait of a model wearing " + product.name + "."}</p>
    <div className={styles.lookGrid}>
      <figure><Image unoptimized src={assetUrl(workspace, product.asset_id)} width={384} height={480}
        alt={product.name + " original product photo"} /><figcaption>Original product</figcaption></figure>
      {result && <figure><Image unoptimized src={assetUrl(workspace, result)} width={384} height={480}
        alt={product.name + " on-model look"} /><figcaption>On-model look</figcaption></figure>}
    </div>
    {studio.loading && <p role="status">Loading your saved look and generation estimate…</p>}
    {active && <div role="status"><p>{job?.statusDetail || (job?.state === "requires_reconciliation"
      ? "Your generation is under review. You can return here to check it." : "Your on-model photograph is being prepared.")}</p>
      <button type="button" className={styles.secondary} disabled={studio.busy} onClick={() => void studio.refresh(job?.id)}>Check status</button></div>}
    {job?.state === "failed" && <p role="status">{job.statusDetail || "The previous generation failed. You can request another look."}</p>}
    {result && canEdit && <div className={styles.actions}>
      <button type="button" className={styles.primary} disabled={locked || blockedReview} onClick={approve}>Approve this look</button>
      {!another && <button className={styles.secondary} disabled={locked} onClick={() => setAnother(true)}>Try another look</button>}
      {blockedReview && <p>This photograph has a reported garment issue. Generate a replacement for approval.</p>}
    </div>}
    {!canEdit && <p>A workspace editor can generate and approve this look.</p>}
    {canEdit && askForGeneration && !studio.loading && <form className={styles.form} onSubmit={generate}>
      {quote?.credits != null && <p className={styles.price}><strong>1 on-model photograph · 4:5</strong>
        <span>{studio.history.complimentary ? 0 : quote.credits} generation credits · Estimated provider cost {new Intl.NumberFormat("en-US", {
          style:"currency",currency:"USD",maximumFractionDigits:3,
        }).format(quote.estimatedUsd)}</span></p>}
      {quote?.enabled ? <>
        <label className={styles.check}><input type="checkbox" checked={rights} disabled={locked}
          onChange={e => setRights(e.target.checked)} />I have permission to send this product photo for generation.</label>
        <button type="submit" className={styles.primary} disabled={locked || !rights}>Generate on-model look</button>
      </> : <>
        <p role="status">{quote?.reason || "A generation estimate is currently unavailable."}</p>
        {quote?.billingRequired ? <Link href={workspaceHref("billing", workspace)}>View billing</Link> :
          !studio.error && <button type="button" className={styles.secondary} disabled={locked}
            onClick={() => void studio.refresh()}>Check generation availability</button>}
      </>}
    </form>}
    {studio.error && <p role="alert">{studio.error} <button type="button" className={styles.secondary}
      disabled={studio.busy} onClick={() => void studio.refresh()}>Reload details</button></p>}
  </section>;
}

export default function MicroCampaignStart(props: StartProps) {
  if (props.campaign && props.product?.asset_id) {
    return <Look {...props} key={props.workspace + props.campaign} campaign={props.campaign} product={{...props.product, asset_id:props.product.asset_id}} />;
  }
  return <Intake {...props} key={props.workspace + (props.campaign || "")} />;
}

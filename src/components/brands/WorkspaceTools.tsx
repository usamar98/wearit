"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PhotoCampaignActions } from "./PhotoCampaignActions";
import { useRef, useState, type FormEvent } from "react";
import {
  businessTypes,
  firstOutputs,
  outputLabels,
  outputStudio,
  resumeWorkspace,
  saveWorkspace as save,
  workspaceHref,
} from "@/lib/brands/merchant-journey";
import BrandQuickStart from "./BrandQuickStart";
import {
  assetUrl,
  defaultBrief,
  defaultKit,
  fonts,
  formats,
  objectives,
  platforms,
  type Asset,
  type Brief,
  type Campaign,
  type Kit,
  type Product,
} from "@/lib/brands/content";
type Props = {
  workspace: string;
  view: string;
  kit: Kit;
  products: Product[];
  assets: Asset[];
  campaigns: Campaign[];
  direction?: string;
  experiments?: string[];
  returnTo?: string;
  extended?: boolean;
};
export default function WorkspaceTools({
  workspace,
  view,
  kit,
  products,
  assets,
  campaigns,
  direction = "",
  experiments = [],
  returnTo = "/brands/dashboard",
  extended = false,
}: Props) {
  const [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [product, setProduct] = useState<Product | null>(null),
    [step, setStep] = useState(1);
  const router = useRouter();
  const workspaceKey = useRef("");
  async function submit(
    e: FormEvent<HTMLFormElement>,
    fn: (data: FormData) => Promise<void>,
  ) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setNote("");
    try {
      await fn(data);
      router.refresh();
    } catch (err) {
      setNote(
        err instanceof Error ? err.message : "Could not complete this action.",
      );
    } finally {
      setBusy(false);
    }
  }
  const status = (
    <p className="brand-status" role="status">
      {busy ? "Saving…" : note}
    </p>
  );
  if (view === "create" || view === "settings")
    return (
      <form
        className="brand-form"
        onSubmit={(e) =>
          submit(e, async (d) => {
            workspaceKey.current ||= crypto.randomUUID();
            const saved = await save({
              action: "create",
              name: d.get("name"),
              onboarding: {
                key: workspaceKey.current,
                businessType: d.get("businessType") || undefined,
                output: d.get("firstOutput"),
              },
            });
            router.push(resumeWorkspace(returnTo, saved.id));
          })
        }
      >
        <h2>Create a workspace</h2>
        <label>
          Brand or studio name
          <input
            name="name"
            required
            autoComplete="organization"
            maxLength={100}
          />
        </label>
        <label>
          Business type (optional)
          <select name="businessType">
            <option value="">Choose later</option>
            {businessTypes.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          What would you like to make first?
          <select name="firstOutput" defaultValue="Static ad">
            {firstOutputs.map((o) => (
              <option key={o} value={o}>
                {outputLabels[o]}
              </option>
            ))}
          </select>
        </label>
        <p>
          Create a private product and campaign draft for free. Photography and
          video generation require credits and a separate confirmation.
        </p>
        <button disabled={busy} className="brand-primary">
          Create workspace
        </button>
        {status}
      </form>
    );
  if (view === "brand-kit")
    return (
      <form
        className="brand-form"
        onSubmit={(e) =>
          submit(e, async (d) => {
            await save({
              action: "kit",
              workspace,
              data: {
                ...kit,
                ...Object.fromEntries(d),
                businessType: d.get("businessType") || undefined,
                platforms: d.getAll("platforms"),
                logo_id: d.get("logo_id") || null,
              },
            });
            setNote("Brand kit saved.");
          })
        }
      >
        <h2>Brand identity</h2>
        <div className="brand-form-grid">
          {(
            [
              ["name", "Brand name"],
              ["website", "Website"],
              ["voice", "Brand voice"],
              ["audience", "Target audience"],
              ["positioning", "Product positioning"],
              ["photography", "Photography preferences"],
              ["cta", "Default call to action"],
            ] as const
          ).map(([k, l]) => (
            <label key={k}>
              {l}
              <input
                name={k}
                required={k === "name"}
                maxLength={160}
                type={k === "website" ? "url" : "text"}
                defaultValue={kit[k]}
              />
            </label>
          ))}
          {(["primary", "secondary"] as const).map((k) => (
            <label key={k}>
              {k === "primary" ? "Primary color" : "Secondary color"}
              <input name={k} type="color" defaultValue={kit[k]} />
            </label>
          ))}
          <label>
            Approved font
            <select name="font" defaultValue={kit.font}>
              {fonts.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Business type
            <select name="businessType" defaultValue={kit.businessType || ""}>
              <option value="">Choose later</option>
              {businessTypes.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Preferred first output
            <select
              name="firstOutput"
              defaultValue={kit.firstOutput || "Static ad"}
            >
              {firstOutputs.map((o) => (
                <option key={o} value={o}>
                  {outputLabels[o]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Brand logo
            <select name="logo_id" defaultValue={kit.logo_id || ""}>
              <option value="">No logo</option>
              {assets
                .filter((a) => a.kind === "logo")
                .map((a) => (
                  <option value={a.id} key={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <fieldset>
          <legend>Preferred platforms</legend>
          {platforms.map((p) => (
            <label className="brand-check" key={p}>
              <input
                type="checkbox"
                name="platforms"
                value={p}
                defaultChecked={kit.platforms.includes(p)}
              />
              {p}
            </label>
          ))}
        </fieldset>
        <button disabled={busy} className="brand-primary">
          Save brand kit
        </button>
        {status}
      </form>
    );
  if (view === "assets")
    return (
      <>
        <form
          className="brand-form"
          onSubmit={(e) =>
            submit(e, async (d) => {
              const res = await fetch(
                "/api/brands/assets?workspace=" + workspace,
                { method: "POST", body: d },
              );
              const out = await res.json();
              if (!res.ok) throw new Error(out.error);
              setNote("Private asset uploaded.");
            })
          }
        >
          <h2>Upload an original</h2>
          <div className="brand-form-grid">
            <label>
              Asset name
              <input name="name" required maxLength={160} />
            </label>
            <label>
              Asset type
              <select name="kind">
                <option value="product">Product photograph</option>
                <option value="logo">Brand logo</option>
                <option value="model">Authorized model reference</option>
              </select>
            </label>
            <label>
              Image under 3 MB
              <input
                name="file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                required
              />
            </label>
          </div>
          <label className="brand-check">
            <input required type="checkbox" name="permission" value="yes" />I
            have commercial rights to this image and permission from anyone
            pictured, including for AI processing when I select it for
            generation.
          </label>
          <button disabled={busy} className="brand-primary">
            Upload asset
          </button>
        </form>
        {status}
        <div className="brand-tiles">
          {assets.map((a) => (
            <article className="brand-tile" key={a.id}>
              {a.kind === "video" ? (
                <video
                  controls
                  preload="metadata"
                  src={assetUrl(workspace, a.id)}
                />
              ) : (
                <Image
                  unoptimized
                  width={400}
                  height={400}
                  loading="lazy"
                  src={assetUrl(workspace, a.id)}
                  alt={a.name}
                />
              )}
              <h3>{a.name}</h3>
              <p>
                {a.kind} · {a.approved ? "Approved" : "Awaiting review"}
              </p>
              <div className="brand-toolbar">
                {a.approved && (
                  <a href={assetUrl(workspace, a.id) + "&download=1"}>
                    Download
                  </a>
                )}
                {a.approved && (a.kind === "product" || (a.kind === "image" && typeof a.metadata?.productId === "string")) && (
                  <PhotoCampaignActions workspace={workspace} photo={a.id}
                    campaign={typeof a.metadata?.campaignId === "string" ? a.metadata.campaignId : undefined} />
                )}
                {a.approved && (a.kind === "model" || (a.metadata?.syntheticModel === true && Boolean(a.metadata?.modelProfile))) &&
                  <Link href={workspaceHref("studio/photography", workspace, { model: a.id })}>Use in photography</Link>}
                {!a.approved && (
                  <button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const r = await fetch(assetUrl(workspace, a.id), {
                          method: "PATCH",
                        });
                        setNote(
                          r.ok ? "Asset approved." : (await r.json()).error,
                        );
                        router.refresh();
                      } catch {
                        setNote("Approval failed.");
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Approve asset
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={async () => {
                    if (
                      !window.confirm(
                        "Permanently delete this asset? Campaigns using it will need a replacement.",
                      )
                    )
                      return;
                    setBusy(true);
                    try {
                      const r = await fetch(assetUrl(workspace, a.id), {
                        method: "DELETE",
                      });
                      setNote(r.ok ? "Asset deleted." : (await r.json()).error);
                      router.refresh();
                    } catch {
                      setNote("Deletion failed.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      </>
    );
  if (view === "products")
    return (
      <>
        <form
          key={product?.id || "new"}
          className="brand-form"
          onSubmit={(e) =>
            submit(e, async (d) => {
              const data = {
                ...Object.fromEntries(d),
                asset_id: d.get("asset_id") || null,
                price_cents: d.get("price")
                  ? Math.round(Number(d.get("price")) * 100)
                  : null,
              };
              await save({
                action: "product",
                workspace,
                id: product?.id || crypto.randomUUID(),
                data,
              });
              setProduct(null);
              setNote("Product saved.");
            })
          }
        >
          <h2>{product ? "Edit product" : "Add a product"}</h2>
          <div className="brand-form-grid">
            {(
              [
                ["name", "Product name"],
                ["description", "Description"],
                ["sku", "SKU"],
                ["category", "Category"],
                ["colors", "Available colors"],
                ["materials", "Materials"],
                ["details", "Other verified attributes"],
                ["product_url", "Product URL"],
                ["currency", "Currency"],
              ] as const
            ).map(([k, label]) => (
              <label key={k}>
                {label}
                <input
                  name={k}
                  required={k === "name" || k === "currency"}
                  defaultValue={product?.[k] ?? (k === "currency" ? "USD" : "")}
                  pattern={k === "currency" ? "[A-Z]{3}" : undefined}
                  maxLength={
                    k === "details" || k === "description" ? 1400 : 160
                  }
                  type={k === "product_url" ? "url" : "text"}
                />
              </label>
            ))}
            <label>
              Verified price
              <input
                type="number"
                step=".01"
                min="0"
                name="price"
                defaultValue={
                  product?.price_cents != null ? product.price_cents / 100 : ""
                }
              />
            </label>
            <label>
              Original photograph
              <select name="asset_id" defaultValue={product?.asset_id || ""}>
                <option value="">Assign later</option>
                {assets
                  .filter((a) => a.kind === "product")
                  .map((a) => (
                    <option value={a.id} key={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <a href={workspaceHref("assets", workspace)}>
            Upload a product photograph
          </a>
          <button disabled={busy} className="brand-primary">
            Save product
          </button>
        </form>
        <details className="brand-form">
          <summary>Import a product CSV</summary>
          <form
            onSubmit={(e) =>
              submit(e, async (d) => {
                const file = d.get("csv");
                if (!(file instanceof File) || file.size > 120000)
                  throw new Error("Choose a CSV under 120 KB.");
                const out = await save({
                  action: "csv",
                  workspace,
                  id: crypto.randomUUID(),
                  csv: await file.text(),
                });
                setNote(out.count + " products imported.");
              })
            }
          >
            <p>
              Include a name column. Optional headers are sku, description,
              category, product_url, price, currency, colors, materials and
              details. Import up to 200 rows.
            </p>
            <label>
              Product CSV
              <input name="csv" required type="file" accept=".csv,text/csv" />
            </label>
            <button disabled={busy}>Import CSV</button>
          </form>
        </details>
        {status}
        <div className="brand-tiles">
          {products.map((p) => (
            <article className="brand-tile" key={p.id}>
              {p.asset_id && (
                <Image
                  unoptimized
                  width={400}
                  height={400}
                  alt={p.name}
                  src={assetUrl(workspace, p.asset_id)}
                />
              )}
              <h3>{p.name}</h3>
              <p>{p.sku || p.category}</p>
              <button
                onClick={() => {
                  setProduct(p);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                Edit product
              </button>
            </article>
          ))}
        </div>
      </>
    );
  const initial: Brief = {
    ...defaultBrief,
    platform: kit.platforms[0] || "Instagram",
    audience: kit.audience,
    voice: kit.voice,
    style: kit.photography || "Editorial",
    cta: kit.cta || defaultKit.cta,
    direction,
    experiments,
  };
  if (!products.length)
    return (
      <BrandQuickStart
        workspace={workspace}
        kit={kit}
        assets={assets}
        direction={direction}
        experiments={experiments}
        extended={extended}
      />
    );
  return (
    <>
      <form
        className="brand-form"
        onSubmit={(e) => {
          if (step < 3) {
            e.preventDefault();
            setStep(step + 1);
            return;
          }
          return submit(e, async (d) => {
            const selected = products.find((p) => p.id === d.get("product"));
            const raw = Object.fromEntries(d),
              outputs = d.getAll("outputs");
            const brief = {
              ...initial,
              ...raw,
              outputs,
              experiments,
              verified: true,
              price:
                selected?.price_cents != null
                  ? (selected.price_cents / 100).toFixed(2) +
                    " " +
                    selected.currency
                  : "",
            };
            const saved = await save({
              action: "campaign",
              id: crypto.randomUUID(),
              workspace,
              name: raw.name,
              product: raw.product,
              brief,
            });
            const studio = outputStudio(outputs[0] as Brief["outputs"][number]);
            router.push(
              workspaceHref(studio, workspace, {
                campaign: saved.id,
              }),
            );
          });
        }}
      >
        <h2>Create a campaign</h2>
        <p>
          Step {step} of 3 ·{" "}
          {
            [
              "Product and placement",
              "Creative direction",
              "Review and create",
            ][step - 1]
          }
        </p>
        <div hidden={step !== 1}>
          <div className="brand-form-grid">
            <label>
              Campaign name
              <input
                required
                maxLength={140}
                name="name"
                placeholder="Winter capsule launch"
              />
            </label>
            <label>
              Merchant product
              <select name="product">
                {products.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                    {p.price_cents != null
                      ? " · " +
                        (p.price_cents / 100).toFixed(2) +
                        " " +
                        p.currency
                      : ""}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Objective
              <select name="objective">
                {objectives.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Platform
              <select name="platform" defaultValue={initial.platform}>
                {platforms.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div hidden={step !== 2}>
          <div className="brand-form-grid">
            {(
              [
                ["audience", "Audience"],
                ["voice", "Brand voice"],
                ["country", "Target country"],
                ["language", "Language"],
                ["style", "Visual style"],
                ["offer", "Verified offer"],
                ["cta", "Call to action"],
                ["direction", "Original creative direction"],
              ] as const
            ).map(([k, l]) => (
              <label key={k}>
                {l}
                <textarea
                  name={k}
                  defaultValue={initial[k]}
                  maxLength={["direction", "audience"].includes(k) ? 1400 : 160}
                />
              </label>
            ))}
            <label>
              Placement
              <select name="format" defaultValue={initial.format}>
                {Object.keys(formats).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div hidden={step !== 3}>
          <fieldset>
            <legend>Planned outputs</legend>
            {[
              "Static ad",
              "Product photography",
              "Video",
              "Carousel",
              "Lifestyle",
              "Product demonstration",
              "Promotion",
            ].map((v, i) => (
              <label className="brand-check" key={v}>
                <input
                  type="checkbox"
                  defaultChecked={!i}
                  name="outputs"
                  value={v}
                />
                {v}
              </label>
            ))}
          </fieldset>
          <p>
            Creating the brief and editing a design cost 0 credits. The studio
            quotes photography or video separately before you confirm each
            generation.
          </p>
          <label className="brand-check">
            <input type="checkbox" required={step === 3} />I verified the
            product details, price and offer for this campaign.
          </label>
        </div>
        <div className="brand-toolbar">
          {step > 1 && (
            <button type="button" onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          <button disabled={busy} className="brand-primary">
            {step < 3 ? "Continue" : "Create editable campaign"}
          </button>
        </div>
        {status}
      </form>
      {campaigns.length > 0 && (
        <div className="brand-form">
          <h2>Saved campaigns</h2>
          {campaigns.map((c) => (
            <p key={c.id}>
              <a
                href={workspaceHref("campaigns", workspace, {
                  campaign: c.id,
                })}
              >
                {c.name}
              </a>{" "}
              · {c.approved ? "Approved" : "Draft"}
            </p>
          ))}
        </div>
      )}
    </>
  );
}

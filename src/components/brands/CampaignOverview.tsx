import Image from "next/image";
import Link from "./WorkspaceNavLink";
import { assetUrl, isCampaignPhoto, type Campaign, type Product } from "@/lib/brands/content";
import { campaignPackageSetupMessage } from "@/lib/brands/campaign-package-server";
import type { CampaignPackage } from "@/lib/brands/campaign-package";
import { workspaceHref } from "@/lib/brands/merchant-journey";
import CampaignPackageButton from "./CampaignPackageButton";
import { PhotoCampaignActions } from "./PhotoCampaignActions";
import styles from "./campaign-overview.module.css";

type Props = { workspace: string; campaign: Campaign; product: Product; record: CampaignPackage | null; canEdit: boolean; canExport: boolean };

export default function CampaignOverview({ workspace, campaign, product, record, canEdit, canExport }: Props) {
  const studio = (path: string) => workspaceHref("studio/" + path, workspace, { campaign: campaign.id });
  if (!record) {
    return (
      <section className={styles.overview} aria-label="Campaign Builder">
        <header className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>Campaign Builder</p>
            <h2>{campaign.name}</h2>
            <p>{product.name}</p>
          </div>
        </header>
        <p>{campaignPackageSetupMessage}</p>
        {canEdit && <div className="brand-toolbar">
          <Link className="brand-plain" href={studio("image-ads")}>Open image ad editor</Link>
          <Link className="brand-plain" href={studio("carousel-ads")}>Open carousel editor</Link>
        </div>}
      </section>
    );
  }
  const photo = record.assets.find((asset) => asset.id === product.asset_id);
  const photos = record.assets.filter((asset) => asset.kind === "image" || asset.kind === "design");
  const approvedVideos = record.assets.filter((asset) => asset.kind === "video" && asset.approved);
  const image = record.designs.find((design) => design.kind === "image");
  const carousel = record.designs.find((design) => design.kind === "carousel");
  const hasApproved = !!record.planner?.approvedAt || record.assets.some((asset) => asset.approved) || record.designs.some((design) => design.approved);
  const source=record.assets.find(a=>a.id===record.brief.sourceAssetId && isCampaignPhoto(a,product,campaign.id));
  const variantHref = (kind:"image"|"carousel",slot:number,opening=false) => workspaceHref(kind==="image"?"studio/image-ads":"studio/carousel-ads",workspace,
    {campaign:campaign.id,...(slot>1?{variant:String(slot)}:{}),...(opening && source?{source:source.id}:{})});
  const stages = [
    { label: "Product photography", href: studio("photography"), detail: photos.filter((item) => item.approved).length + " approved" },
    { label: "Image ad", href: studio("image-ads"), detail: image ? (image.approved ? "Approved" : "Draft") : "Create an ad" },
    { label: "Carousel", href: studio("carousel-ads"), detail: carousel ? carousel.design.cards.length + (carousel.approved ? " approved cards" : " draft cards") : "Build a carousel" },
    { label: "Campaign video", href: studio("video-ads"), detail: approvedVideos.length + " approved" },
    { label: "Talking ad", href: studio("talking-ads"), detail: "Write a presenter script" },
    { label: "Outfit photography", href: studio("outfit-photos"), detail: "Style this product with other pieces" },
  ];
  return (
    <section className={styles.overview} aria-label="Campaign Builder">
      <header className={styles.heading}>
        {photo && <Image unoptimized src={assetUrl(workspace, photo.id)} width={84} height={104} alt={product.name} />}
        <div>
          <p className={styles.eyebrow}>Campaign Builder</p>
          <h2>{record.name}</h2>
          <p>{[product.name, record.brief.objective, record.brief.platform, record.brief.country].filter(Boolean).join(" · ")}</p>
          {canEdit && photo && isCampaignPhoto(photo, product, campaign.id) &&
            <PhotoCampaignActions workspace={workspace} photo={photo.id} campaign={campaign.id} />}
        </div>
      </header>
      <div className="brand-toolbar"><Link className="brand-plain" href={workspaceHref("campaigns/planner",workspace,{campaign:campaign.id})}>{record.planner ? "Open approved campaign plan" : "Plan campaign package"}</Link></div>
      {record.planner && <p><strong>Planned package</strong><br/>{Object.entries(record.planner.quantities).map(([key,count])=>count+" "+key).join(" · ")}</p>}
      {record.brief.direction && <p><strong>Creative direction</strong><br />{record.brief.direction}</p>}
      <section aria-label="Campaign research">
        <h3>Research references</h3>
        {!!record.brief.researchReferences?.length && <ul>
          {record.brief.researchReferences.map(ref => <li key={ref.id}>
            <Link href={workspaceHref("intelligence/ads", workspace, { campaign: campaign.id, ad: ref.adId, platform: ref.platform })}>
              {ref.advertiser || "Ad reference"} · {ref.platform === "meta" ? "Meta" : "TikTok"}
            </Link>
          </li>)}
        </ul>}
        <Link className="brand-plain" href={workspaceHref("intelligence/saved", workspace, { campaign: campaign.id })}>
          {canEdit ? "Choose saved ads in AdRadar" : "View saved ads in AdRadar"}
        </Link>
      </section>
      {record.supportsVariants && <section aria-label="Campaign design variations">
        <h3>Design variations</h3>
        {(["image","carousel"] as const).map(kind=>{
          const versions=record.designs.filter(d=>d.kind===kind);
          const planned=(kind==="image" ? record.planner?.quantities.ads : record.planner?.quantities.carousels) ?? 0;
          const count=Math.min(12,Math.max(1,planned,...versions.map(d=>d.variant ?? 1)));
          const title=kind==="image"?"Image ad":"Carousel";
          return <div key={kind}><h4>{kind==="image"?"Image ads":"Carousels"}</h4>
            <ul>{Array.from({length:count},(_,i)=>{
              const slot=i+1, version=versions.find(d=>(d.variant ?? 1)===slot);
              const name=version?.label || title+" "+slot;
              return <li key={slot}>{canEdit?<Link href={variantHref(kind,slot,!version)}>{name}</Link>:name} · {version?(version.approved?"Approved":"Draft"):"Planned"}</li>;
            })}</ul>
            {canEdit && count<12 && <Link className="brand-plain" href={variantHref(kind,count+1,true)}>Add {kind==="image"?"image ad":"carousel"} variation</Link>}
          </div>;
        })}
      </section>}
      <ul className={styles.stages}>
        {stages.map((stage) => (
          <li key={stage.label}>
            {canEdit ? <Link href={stage.href}>{stage.label}</Link> : <span>{stage.label}</span>}
            <span>{stage.detail}</span>
          </li>
        ))}
      </ul>
      {photos.some((asset) => asset.approved) && (
        <div>
          <h3>Approved photos</h3>
          <ul className={styles.photos}>
            {photos.filter((asset) => asset.approved).map((asset) => (
              <li key={asset.id}>
                <Image unoptimized src={assetUrl(workspace, asset.id)} width={180} height={210} alt={asset.name} />
                <strong>{asset.name}</strong>
                {canEdit && isCampaignPhoto(asset, product, campaign.id) &&
                  <PhotoCampaignActions workspace={workspace} photo={asset.id} campaign={campaign.id} />}
              </li>
            ))}
          </ul>
        </div>
      )}
      {approvedVideos.length > 0 && (
        <div>
          <h3>Approved videos</h3>
          <ul className={styles.photos}>
            {approvedVideos.map((video) => (
              <li key={video.id}>
                <video controls playsInline preload="none" aria-label={video.name} src={assetUrl(workspace, video.id)} />
                <strong>{video.name}</strong>
                {canEdit && video.metadata?.productId === product.id &&
                  !(typeof video.metadata.durationSeconds === "number" && video.metadata.durationSeconds > 10) &&
                  (!video.metadata.campaignId || video.metadata.campaignId === campaign.id) &&
                  <Link className="brand-plain" href={workspaceHref("studio/media-tools", workspace, {
                  campaign: campaign.id, source: video.id, tool: "upscale",
                })}>Upscale video</Link>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className={styles.package}>
        <div>
          <h3>Campaign package</h3>
          <p>Download approved photos, ad designs, carousel cards, videos and copy together.</p>
        </div>
        {canEdit && canExport && hasApproved
          ? <CampaignPackageButton workspace={workspace} campaign={campaign.id} revision={campaign.revision} />
          : canEdit && !canExport
            ? <Link className="brand-plain" href={workspaceHref("billing", workspace)}>View business plans</Link>
            : !hasApproved && <p>Approve a campaign asset to prepare the download.</p>}
      </div>
    </section>
  );
}

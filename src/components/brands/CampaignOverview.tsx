import Image from "next/image";
import Link from "next/link";
import { assetUrl, isCampaignPhoto, type Campaign, type Product } from "@/lib/brands/content";
import { campaignPackageSetupMessage, readCampaignPackage } from "@/lib/brands/campaign-package-server";
import { workspaceHref } from "@/lib/brands/merchant-journey";
import CampaignPackageButton from "./CampaignPackageButton";
import { PhotoCampaignActions } from "./PhotoCampaignActions";
import styles from "./campaign-overview.module.css";

type Props = { workspace: string; campaign: Campaign; product: Product; canEdit: boolean; canExport: boolean };

export default async function CampaignOverview({ workspace, campaign, product, canEdit, canExport }: Props) {
  const record = await readCampaignPackage(workspace, campaign.id);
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
  const hasApproved = record.assets.some((asset) => asset.approved) || record.designs.some((design) => design.approved);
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
      {record.brief.direction && <p><strong>Creative direction</strong><br />{record.brief.direction}</p>}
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

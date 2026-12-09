import Image from "next/image";
import { ArrowUpRight, Clapperboard, GalleryHorizontalEnd, Mic, Scan } from "lucide-react";
import { assetUrl, type Asset } from "@/lib/brands/content";
import { workspaceSectionHref, type WorkspacePath } from "@/lib/brands/workspace-sections";
import WorkspaceNavLink from "./WorkspaceNavLink";
import styles from "./workspace-tool-gallery.module.css";

// These are the bundled studio walkthrough photographs and the actual Winter Edition
// export used on the public showcase. A workspace's approved fal output takes priority.
const cards = [
  { title: "AI UGC Studio", path: "ugc-studio", description: "Direct a creator try-on with your garment, model and opening hook.",
    image: "/studio-scroll/knit-interior.webp", alt: "The striped knit styled in a sunlit interior", caption: "Creator scene reference" },
  { title: "AI Photography", path: "studio/photography", description: "Turn a product photograph into an on-model or studio image.",
    image: "/studio-scroll/shirt-studio.webp", alt: "An Oxford shirt styled on a studio model", caption: "Studio photograph" },
  { title: "Ad Studio", path: "studio/image-ads", description: "Build image ads, carousels and video from an approved photo.",
    image: "/home-studio/winter-campaign.webp", alt: "Exported Winter Edition outerwear ad", caption: "Exported image ad" },
  { title: "Collection Studio", path: "studio/outfit-photos", description: "Style several pieces together in one outfit photograph.",
    image: "/studio-scroll/jacket-studio.webp", alt: "Quilted jacket worn as part of a styled look", caption: "Outfit reference" },
] as const;

const shortcuts = [
  { title: "Create a carousel", path: "studio/carousel-ads", icon: GalleryHorizontalEnd },
  { title: "Create a video ad", path: "studio/video-ads", icon: Clapperboard },
  { title: "Make a talking ad", path: "studio/talking-ads", icon: Mic },
  { title: "Edit photos and videos", path: "studio/media-tools", icon: Scan },
] as const;

function exampleFor(path: WorkspacePath, assets: Asset[]) {
  return assets.find(asset => {
    if (!asset.approved) return false;
    if (path === "studio/image-ads" && asset.kind === "design" && asset.mime.startsWith("image/")) return true;
    if (!asset.metadata?.jobId || asset.metadata.provider !== "fal") return false;
    const model = String(asset.metadata.model);
    if (path === "studio/image-ads") return asset.kind === "video" && asset.mime.startsWith("video/");
    const creatorFormat = ["creator", "talking-creator", "styling-demo", "outfit-reveal"].includes(String(asset.metadata.campaignFormat));
    if (path === "ugc-studio") return asset.kind === "video" && asset.mime.startsWith("video/") &&
      (model === "talking-ad" || model === "video-fashion-film-audio" || (model === "video-minimax" && creatorFormat));
    if (asset.kind !== "image" || !asset.mime.startsWith("image/")) return false;
    return path === "studio/outfit-photos" ? model === "outfit" : model !== "outfit";
  });
}

export default function WorkspaceToolGallery({ workspace, campaign, assets, canEdit }: {
  workspace: string; campaign?: string; assets: Asset[]; canEdit: boolean;
}) {
  const href = (path: WorkspacePath) => workspaceSectionHref(path, workspace, { campaign });
  return (
    <section className={styles.gallery} aria-labelledby="creative-studio-heading">
      <h2 id="creative-studio-heading" className={styles.heading}>Creative studio</h2>
      <div className={styles.cards}>
        {cards.map(card => {
          const asset = exampleFor(card.path, assets);
          return <WorkspaceNavLink key={card.path} className={styles.card}
            href={href(card.path === "ugc-studio" && !canEdit ? "studio/talking-ads" : card.path)}
            aria-label={card.title} aria-describedby={"help-" + card.path.split("/").pop()}>
            <div className={styles.preview}>
              {asset?.kind === "video" ?
                <video src={assetUrl(workspace, asset.id) + "#t=0.05"} aria-label={asset.name} muted playsInline preload="metadata" /> :
                <Image src={asset ? assetUrl(workspace, asset.id) : card.image} unoptimized
                  alt={asset?.name ?? card.alt} fill sizes="(max-width: 600px) 46vw, (max-width: 1100px) 34vw, 22vw" />}
              <small className={styles.caption}>{asset ? "From your workspace" : card.caption}</small>
            </div>
            <span className={styles.info}>
              <span className={styles.title}>{card.title}<ArrowUpRight aria-hidden="true" size={17} /></span>
              <span className={styles.description} id={"help-" + card.path.split("/").pop()}>{card.description}</span>
            </span>
          </WorkspaceNavLink>;
        })}
      </div>
      <nav className={styles.shortcuts} aria-label="More creative tools">
        {shortcuts.map(({ title, path, icon: Icon }) => (
          <WorkspaceNavLink key={path} href={href(path)}><Icon size={16} aria-hidden="true" />{title}</WorkspaceNavLink>
        ))}
      </nav>
    </section>
  );
}

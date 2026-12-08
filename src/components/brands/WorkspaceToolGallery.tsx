import Image from "next/image";
import { ArrowUpRight, Film, Layers3, Mic, Scan, UserRound } from "lucide-react";
import { workspaceHref } from "@/lib/brands/merchant-journey";
import WorkspaceNavLink from "./WorkspaceNavLink";
import styles from "./workspace-tool-gallery.module.css";

const cardSizes = "(max-width: 760px) 46vw, (max-width: 1060px) 38vw, (max-width: 1800px) 20vw, 370px";

function PhotographyPreview() {
  return (
    <div className={`${styles.preview} ${styles.photography}`}>
      <Image src="/home-studio/ivory-blazer-model.webp" alt="" fill sizes={cardSizes} />
      <span className={styles.garmentInset}>
        <Image src="/home-studio/ivory-blazer-upload.webp" alt="" fill sizes="112px" />
      </span>
    </div>
  );
}

function AdPreview() {
  return (
    <div className={`${styles.preview} ${styles.ad}`}>
      <Image src="/editorial/winter-edit.webp" alt="" fill sizes={cardSizes} />
      <span className={styles.print}>
        <Image src="/home-studio/winter-campaign.webp" alt="" fill sizes="180px" />
      </span>
    </div>
  );
}

function CarouselPreview() {
  return (
    <div className={`${styles.preview} ${styles.carousel}`}>
      <span className={styles.backSlide}>
        <Image src="/studio-scroll/knit-street.webp" alt="" fill sizes="170px" />
      </span>
      <span className={styles.frontSlide}>
        <Image src="/studio-scroll/knit-interior.webp" alt="" fill sizes="190px" />
      </span>
    </div>
  );
}

function VideoPreview() {
  return (
    <div className={`${styles.preview} ${styles.video}`}>
      <Image src="/home-studio/motion-poster.webp" alt="" fill sizes={cardSizes} />
      <span className={styles.filmLength} aria-hidden="true"><Film size={13} />5–30s</span>
    </div>
  );
}

const tools = [
  { title: "Product photography", action: "Create product photography", path: "studio/photography", description: "Turn a garment photo into an on-model shot.", preview: PhotographyPreview },
  { title: "Image ad", action: "Create an image ad", path: "studio/image-ads", description: "Add your headline, offer and brand styling.", preview: AdPreview },
  { title: "Carousel", action: "Create a carousel", path: "studio/carousel-ads", description: "Tell a product story across a set of slides.", preview: CarouselPreview },
  { title: "Video ad", action: "Create a video ad", path: "studio/video-ads", description: "Write a prompt for a 5–30 second ad, or direct a runway walk or spoken introduction.", preview: VideoPreview },
];

const shortcuts = [
  { title: "Make a talking ad", path: "studio/talking-ads", icon: Mic },
  { title: "Create a brand model", path: "studio/brand-models", icon: UserRound },
  { title: "Style an outfit", path: "studio/outfit-photos", icon: Layers3 },
  { title: "Edit photos and videos", path: "studio/media-tools", icon: Scan },
];

export default function WorkspaceToolGallery({ workspace, campaign }: { workspace: string; campaign?: string }) {
  const href = (path: string) => workspaceHref(path, workspace, campaign && path !== "studio/brand-models" ? { campaign } : {});
  return (
    <section className={styles.gallery} aria-labelledby="creative-studio-heading">
      <h2 id="creative-studio-heading" className={styles.heading}>Creative studio</h2>
      <div className={styles.cards}>
        {tools.map(({ title, action, path, description, preview: Preview }) => (
          <WorkspaceNavLink key={path} className={styles.card} href={href(path)}
            aria-label={action} aria-describedby={`tool-help-${path.split("/")[1]}`}>
            <Preview />
            <div className={styles.info}>
              <span className={styles.title}>{title}<ArrowUpRight aria-hidden="true" size={17} /></span>
              <span className={styles.description} id={`tool-help-${path.split("/")[1]}`}>{description}</span>
            </div>
          </WorkspaceNavLink>
        ))}
      </div>
      <nav className={styles.shortcuts} aria-label="More creative tools">
        {shortcuts.map(({ title, path, icon: Icon }) => (
          <WorkspaceNavLink key={path} href={href(path)}>
            <Icon size={16} aria-hidden="true" />{title}
          </WorkspaceNavLink>
        ))}
      </nav>
    </section>
  );
}

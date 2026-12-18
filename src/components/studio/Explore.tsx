"use client";
import { useLocale } from "@/components/Locale";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Camera,
  Clapperboard,
  FolderOpen,
  Mic,
  Plus,
} from "lucide-react";
import {
  studioHref,
  type CreationMode,
  type StudioSession,
} from "@/lib/brands/fashion-studio";
import { Reel, StudioExamples } from "./StudioExamples";
import x from "./examples.module.css";
import { presets } from "./presets";
import s from "./studio.module.css";

function Film({ workspace }: { workspace: string }) {
  const { t } = useLocale();
  return (
    <div className={s.film}>
      <Reel name="editorial" title={t("Editorial campaign")} />
      <Link
        className={s.story}
        href={studioHref("video", workspace, "", "director")}
        prefetch={false}
      >
        <span className={s.heroIcon}>
          <Clapperboard size={21} />
        </span>
        <h2>{t("AI Video")}</h2>
        <p>{t("Direct the model, movement and camera.")}</p>
        <span className={s.heroLink}>
          {t("Create video")} <ArrowUpRight size={16} />
        </span>
      </Link>
      <span className={x.reference}>{t("Reference film")}</span>
    </div>
  );
}

// Each row pairs still portraits with art-directed campaign layouts.
// Links reuse the same preset IDs that the creation forms accept.
const library = [
  ["studio", "studio-scroll/jacket-studio"],
  ["cinema", "editorial/winter-edit", "Outerwear", "The winter edit"],
  ["evening", "editorial/after-dark"],
  ["walk", "editorial/off-duty", "Essentials", "Off duty"],
  ["push", "editorial/holiday-party", "Occasionwear", "After hours"],
  ["natural", "studio-scroll/knit-interior"],
  ["runway", "home-studio/ivory-blazer-model", "Tailoring", "The new suit"],
  ["outdoor", "editorial/winter-wedding"],
  ["city", "studio-scroll/knit-street"],
  ["detail", "home-studio/garment-detail", "Knitwear", "Soft layers"],
  ["turn", "studio-scroll/shirt-studio"],
  ["creator", "studio-scroll/knit-studio", "The collection", "In stripes"],
] as const;

function Styles({ workspace }: { workspace: string }) {
  const { t } = useLocale();
  return (
    <section className={s.presets} aria-labelledby="styles">
      <div className={s.row}>
        <h2 id="styles">{t("Style library")}</h2>
      </div>
      <div className={s.gallery}>
        {library.map(([id, image, line, title]) => {
          const p = presets.find((item) => item.id === id)!;
          return (
            <Link
              className={s.tile}
              key={id}
              href={studioHref(p.mode, workspace, "", id)}
              prefetch={false}
              aria-label={t(p.label) + " · " + t(p.mode)}
              data-style={title ? "ad" : "portrait"}
            >
              <div className={s.cover}>
                <Image
                  src={"/" + image + ".webp"}
                  alt=""
                  fill
                  sizes="(max-width: 760px) 48vw, (max-width: 1100px) 24vw, 21vw"
                  style={{ objectPosition: p.focus }}
                />
                {title && (
                  <div aria-hidden className={s.artwork} data-layout={id}>
                    <span>{t(line)}</span>
                    <strong>{t(title)}</strong>
                    <small>{t("Shop the edit")}</small>
                  </div>
                )}
              </div>
              <span className={s.caption}>
                {t(p.label)}
                <ArrowUpRight size={15} />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function Explore({ session }: { session: StudioSession }) {
  const { t } = useLocale();
  return (
    <>
      <div className={s.welcome + " " + x.welcome}>
        <div>
          <h1 className={s.headline}>
            {t("Create with")} <i>WearBrief.</i>
          </h1>
          <p>
            {t(
              "One garment, one campaign. Keep your photos, films and creator ads together.",
            )}
          </p>
        </div>
        <Link
          className={s.dark}
          href={studioHref("campaign", session.workspace)}
        >
          <Plus size={16} />
          {t("Create campaign")}
        </Link>
      </div>
      <div className={s.heroes + " " + x.heroes}>
        <div className={s.still}>
          <Image
            alt=""
            src="/home-studio/ivory-blazer-model.webp"
            fill
            preload
            sizes="(max-width: 700px) 80vw, 34vw"
          />
          <Link
            className={s.story}
            href={studioHref("photo", session.workspace)}
            prefetch={false}
          >
            <span className={s.heroIcon}>
              <Camera size={21} />
            </span>
            <h2>{t("AI Photography")}</h2>
            <p>{t("Turn a product into a photoshoot.")}</p>
            <span className={s.heroLink}>
              {t("Create photo")} <ArrowUpRight size={16} />
            </span>
          </Link>
        </div>
        <Film workspace={session.workspace} />
        <div className={s.still + " " + s.creatorCard}>
          <Image
            alt=""
            src="/studio-scroll/knit-interior.webp"
            fill
            loading="eager"
            sizes="(max-width: 700px) 80vw, 30vw"
          />
          <Link
            className={s.story}
            href={studioHref("ugc", session.workspace)}
            prefetch={false}
          >
            <span className={s.heroIcon}>
              <Mic size={21} />
            </span>
            <h2>{t("UGC Ads")}</h2>
            <p>{t("Creator try-ons with speech and subtitles.")}</p>
            <span className={s.heroLink}>
              {t("Create ad")} <ArrowUpRight size={16} />
            </span>
          </Link>
        </div>
      </div>
      <StudioExamples workspace={session.workspace} />
      <Styles workspace={session.workspace} />
      {session.signedIn && session.projects.length > 0 && (
        <ProjectShelf session={session} />
      )}
    </>
  );
}

export function ProjectShelf({
  session,
  page,
  mode,
  preset,
}: {
  session: StudioSession;
  page?: number;
  mode?: CreationMode;
  preset?: string;
}) {
  const { t } = useLocale();
  const { signedIn, workspace, projects, more } = session;
  const link = studioHref("projects", workspace);
  const next = studioHref("campaign", workspace);
  return (
    <section className={s.shelf} aria-label={t("Projects")}>
      <div className={s.row}>
        {page ? (
          <h1 className={s.headline}>{t("My projects")}</h1>
        ) : (
          <h2>
            {mode === "video" ? t("Use a project photo") : t("Recent projects")}
          </h2>
        )}
        {page ? (
          <Link className={s.dark} href={next}>
            <Plus size={16} />
            {t("New project")}
          </Link>
        ) : (
          <Link className={s.seeAll} href={link}>
            {t("View all")} <ArrowRight size={15} />
          </Link>
        )}
      </div>
      {!projects.length && !session.unavailable && (
        <div className={s.empty}>
          <FolderOpen size={31} />
          <h2>
            {page && page > 1
              ? t("No more projects")
              : t("Your shoots in one place")}
          </h2>
          <p>
            {signedIn
              ? t(
                  "Each product gets its own project with all your photos and videos.",
                )
              : t(
                  "Log in to access your saved photos, videos and works in progress.",
                )}
          </p>
          <Link
            className={s.dark}
            href={signedIn ? next : "/login?next=" + encodeURIComponent(link)}
          >
            {signedIn ? t("Create campaign") : t("Log in to My projects")}
          </Link>
        </div>
      )}
      <div className={s.projectGrid}>
        {projects.map((p) => (
          <div key={p.id} className={s.tile}>
            <Link
              href={studioHref(mode || "campaign", workspace, p.id, preset)}
              prefetch={false}
            >
              <div className={s.cover}>
                {p.cover ? (
                  <Image
                    src={
                      "/api/brands/assets/" +
                      p.cover +
                      "?workspace=" +
                      workspace
                    }
                    unoptimized
                    alt=""
                    fill
                  />
                ) : (
                  <FolderOpen size={22} />
                )}
              </div>
              <span className={s.caption}>
                <span>{p.name}</span>
                <ArrowUpRight size={16} />
              </span>
            </Link>
            {!mode && (
              <div className={s.quick}>
                <Link
                  href={studioHref("photo", workspace, p.id)}
                  prefetch={false}
                  aria-label={t("Photos for {name}", { name: p.name })}
                >
                  <Camera size={14} />
                  {t("Photos")}
                </Link>
                <Link
                  href={studioHref("video", workspace, p.id)}
                  prefetch={false}
                  aria-label={t("Videos for {name}", { name: p.name })}
                >
                  <Clapperboard size={14} />
                  {t("Videos")}
                </Link>
                <Link
                  href={studioHref("ugc", workspace, p.id)}
                  prefetch={false}
                  aria-label={t("UGC ads for {name}", { name: p.name })}
                >
                  <Mic size={14} />
                  UGC
                </Link>
              </div>
            )}
          </div>
        ))}
      </div>
      {page && (page > 1 || more) && (
        <div className={s.pager}>
          {page > 1 && (
            <Link
              href={studioHref("projects", workspace, "", "", "", page - 1)}
            >
              <ArrowLeft size={16} /> {t("Previous")}
            </Link>
          )}
          {more && (
            <Link
              href={studioHref("projects", workspace, "", "", "", page + 1)}
            >
              {t("Next")} <ArrowRight size={16} />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

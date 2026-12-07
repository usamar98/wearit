"use client";

import Image from "next/image";
import { Play } from "lucide-react";
import { useState } from "react";
import type { PublicAdCreative } from "@/lib/brands/public-ad-types";
import css from "./PublicRadar.module.css";

export function PublicAdPreview({ ad }: { ad: PublicAdCreative }) {
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);
  const media = ad.media;
  const name = ad.advertiser || "this advertiser";
  const label = `Advertisement from ${name}`;
  if (!media || failed) {
    return <div className={css.noPreview}>Media preview unavailable</div>;
  }
  if (media.kind === "image") {
    return (
      <Image src={media.url} alt={label} width={720} height={540}
        className={css.adImage} unoptimized referrerPolicy="no-referrer"
        onError={() => setFailed(true)} />
    );
  }
  if (media.kind === "video") {
    return (
      <video className={css.adVideo} src={media.url} poster={media.poster}
        controls playsInline preload={media.poster ? "none" : "metadata"} aria-label={label}
        onError={() => setFailed(true)} />
    );
  }
  if (playing) {
    return <iframe className={css.adEmbed} src={`${media.url}?autoplay=1&playsinline=1`}
      title={label} allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
      referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />;
  }
  return (
    <button className={css.playPreview} type="button" onClick={() => setPlaying(true)}
      aria-label={`Play advertisement from ${name}`}>
      {media.poster && !posterFailed && <Image src={media.poster} alt="" width={720} height={540}
        unoptimized className={css.adImage} referrerPolicy="no-referrer" onError={() => setPosterFailed(true)} />}
      <span><Play size={18} fill="currentColor" aria-hidden="true" /> Play ad</span>
    </button>
  );
}

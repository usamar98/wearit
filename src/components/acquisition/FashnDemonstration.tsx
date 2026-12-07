"use client";
import { useState } from "react";

export function FashnDemonstration() {
  const [loaded, setLoaded] = useState(false);
  return (
    <section className="acquisition-video">
      <h2>See FASHN try on a dress</h2>
      <p>
        In this demonstration, FASHN Agent puts a blue dress on a model and adds
        accessories. WearBrief’s fitting room creates a preview from your portrait
        and one garment.
      </p>
      {loaded ? (
        <iframe
          title="FASHN Agent virtual try-on demonstration"
          src="https://www.youtube-nocookie.com/embed/HO8eqNIp4bk"
          width="640"
          height="360"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="encrypted-media; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <button
          className="button secondary"
          type="button"
          onClick={() => setLoaded(true)}
        >
          Load FASHN’s video from YouTube
        </button>
      )}
      <p>
        <a
          className="room-link"
          href="https://help.fashn.ai/using-fashn/guides/virtual-try-on/getting-started-with-virtual-try-on"
        >
          Read the illustrated FASHN walkthrough
        </a>
      </p>
    </section>
  );
}

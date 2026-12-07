"use client";

const src = "https://www.ship-or-die.com/hackathon/verify.js";
const siteId = "270936ca83d6b2c6758f99ab9d87fe64a2dc2b08";

export function VerificationHead() {
  if (typeof window === "undefined") {
    // Keep the provider's bare defer attribute in the original HTML response.
    const tag = `<script defer src="${src}" data-site="${siteId}"></script>`;
    return <head dangerouslySetInnerHTML={{ __html: tag }} />;
  }

  // Hydrate the parsed tag alongside the metadata and styles managed by Next.
  return (
    <head>
      <script defer src={src} data-site={siteId}></script>
    </head>
  );
}

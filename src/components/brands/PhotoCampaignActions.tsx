"use client";

import Link from "./WorkspaceNavLink";
import { useWorkspaceRouter } from "./WorkspaceTransition";
import { useState } from "react";
import { saveWorkspace, workspaceHref } from "@/lib/brands/merchant-journey";

const outputs = [
  ["studio/image-ads", "Create image ad"],
  ["studio/carousel-ads", "Build carousel"],
  ["studio/video-ads", "Create a fashion video ad"],
  ["studio/talking-ads", "Create a talking ad"],
  ["studio/media-tools", "Reframe photo"],
] as const;

export function PhotoCampaignActions({ workspace, photo, campaign }: {
  workspace: string; photo: string; campaign?: string;
}) {
  const router = useWorkspaceRouter();
  const [opening, setOpening] = useState("");
  const [error, setError] = useState("");

  async function open(studio: string) {
    if (opening) return;
    const navigate = router.afterSave();
    setOpening(studio);
    setError("");
    try {
      const draft = await saveWorkspace({ action: "campaignFromPhoto", workspace, asset: photo });
      navigate(workspaceHref(studio, workspace, { campaign: draft.id, source: photo }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The campaign could not be opened.");
    } finally {
      setOpening("");
    }
  }

  return (
    <div>
      <div className="brand-toolbar" aria-label="Use approved photo">
        {outputs.map(([studio, label]) => campaign ? (
          <Link key={studio} prefetch={false} className="brand-plain"
            href={workspaceHref(studio, workspace, { campaign, source: photo })}>{label}</Link>
        ) : (
          <button key={studio} type="button" disabled={Boolean(opening)} onClick={() => open(studio)}>
            {opening === studio ? "Preparing campaign…" : label}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

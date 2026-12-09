"use client";

import Link from "./WorkspaceNavLink";
import { useWorkspaceRouter } from "./WorkspaceTransition";
import { useState } from "react";
import { saveWorkspace, workspaceHref } from "@/lib/brands/merchant-journey";
import { advancedTools } from "@/lib/brands/advanced-tools";
import { deskFormatLabels, deskVideoStudioFormat, isDeskVideo, type CampaignDeskChoices } from "@/lib/brands/campaign-desk-options";
import styles from "./GenerationStudio.module.css";

const outputs = [
  ["studio/image-ads", "Create image ad"],
  ["studio/carousel-ads", "Build carousel"],
  ["studio/video-ads", "Create a fashion video ad"],
  ["studio/talking-ads", "Create a talking ad"],
] as const;

const photoTools = advancedTools.filter(tool => tool.path === "studio/media-tools" && tool.key !== "video-upscale");

export function PhotoCampaignActions({ workspace, photo, campaign, format }: {
  workspace: string; photo: string; campaign?: string; format?: CampaignDeskChoices["format"];
}) {
  const router = useWorkspaceRouter();
  const [opening, setOpening] = useState("");
  const [error, setError] = useState("");

  function href(studio: string, campaignId: string, tool?: string) {
    return workspaceHref(studio, workspace, { campaign: campaignId, source: photo, ...(tool && { tool }) });
  }

  async function open(studio: string, tool?: string) {
    if (opening) return;
    const navigate = router.afterSave();
    setOpening(tool ?? studio);
    setError("");
    try {
      const draft = await saveWorkspace({ action: "campaignFromPhoto", workspace, asset: photo });
      navigate(href(studio, draft.id, tool));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The campaign could not be opened.");
    } finally {
      setOpening("");
    }
  }

  function action(studio: string, label: string, tool?: string) {
    const key = tool ?? studio;
    if (campaign) return <Link key={key} prefetch={false} className="brand-plain" href={href(studio, campaign, tool)}>{label}</Link>;
    return <button key={key} type="button" disabled={Boolean(opening)} onClick={() => open(studio, tool)}>
      {opening === key ? "Preparing campaign…" : label}
    </button>;
  }

  const nextStudio = !format || format === "photography" ? undefined
    : isDeskVideo(format) ? "studio/video-ads" : format === "image" ? "studio/image-ads" : "studio/carousel-ads";
  const otherOutputs = <div className="brand-toolbar" aria-label="Use approved photo">
    {outputs.filter(([studio]) => studio !== nextStudio).map(([studio, label]) => action(studio, label))}
  </div>;

  return (
    <div>
      {nextStudio && format && campaign ? <>
        <Link className={styles.primary} href={workspaceHref(nextStudio, workspace, {
          campaign, source: photo, ...(isDeskVideo(format) && { format: deskVideoStudioFormat(format) }),
        })}>Continue to {deskFormatLabels[format].toLowerCase()}</Link>
        <details><summary>Other ad formats</summary>{otherOutputs}</details>
      </> : otherOutputs}
      <details>
        <summary>Photo tools</summary>
        <div className="brand-toolbar">
          {action("studio/photography", "Use as photography reference")}
          {photoTools.map(({ path, label, key }) => action(path, label, key))}
        </div>
      </details>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

"use client";
import { useLocale } from "@/components/Locale";

import { useEffect, useMemo, useRef, useState } from "react";
import { Captions, Check, Download } from "lucide-react";
import {
  studioRequest,
  type useAdvancedStudioJobs,
} from "@/components/brands/useAdvancedStudioJobs";
import { assetUrl } from "@/lib/brands/content";
import type { PublicJob } from "@/lib/brands/fal-contract";
import type { UgcModel } from "@/lib/brands/fashion-studio";
import { subtitleFile, timeSubtitles } from "@/lib/brands/subtitles";
import { audioLevels, captionedMp4, downloadBlob } from "./ad-media";
import s from "./studio.module.css";

type Props = {
  job: PublicJob;
  model: UgcModel;
  studio: ReturnType<typeof useAdvancedStudioJobs>;
  workspace: string;
  canEdit: boolean;
};

export function SpokenPreview({
  job,
  model,
  studio,
  workspace,
  canEdit,
}: Props) {
  const { t } = useLocale();
  const url = assetUrl(workspace, job.assetId!);
  const player = useRef<HTMLVideoElement>(null);
  const [file, setFile] = useState<Blob>();
  const [local, setLocal] = useState("");
  const [failed, setFailed] = useState(false);
  const [levels, setLevels] = useState<number[]>([]);
  const [analyzing, analyze] = useState(true);
  const [text, edit] = useState(job.subtitleText || job.script || "");
  const changed = text.trim() !== (job.subtitleText || job.script || "");
  const cues = useMemo(
    () =>
      job.subtitleCues?.length &&
      job.subtitleCues.map((c) => c.text).join(" ") === text.trim()
        ? job.subtitleCues
        : timeSubtitles(text, model, levels),
    [text, model, levels, job.subtitleCues],
  );
  const [show, toggle] = useState(true);
  const [progress, report] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const locked = studio.busy || progress !== null;
  const valid = cues.length > 0 && /[\p{L}\p{N}]/u.test(text);
  const base =
    "WearBrief-" +
    (model === "talking-ad" ? "try-on-" : "intro-") +
    job.id.slice(0, 8);
  useEffect(() => {
    const controller = new AbortController();
    let preview = "";
    async function load() {
      try {
        const response = await fetch(url, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Could not load clip");
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        preview = URL.createObjectURL(blob);
        setFile(blob);
        setLocal(preview);
        const audio = await audioLevels(blob);
        if (!controller.signal.aborted) setLevels(audio);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) analyze(false);
      }
    }
    void load();
    return () => {
      controller.abort();
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [url]);

  useEffect(() => {
    const video = player.current;
    if (!video || typeof VTTCue === "undefined") return;
    const track =
      video.textTracks[0] ||
      video.addTextTrack("captions", "Automatic subtitles", "en");
    track.mode = show ? "showing" : "hidden";
    const entries = cues.map((cue) => {
      const item = new VTTCue(cue.start, cue.end, cue.text);
      item.line = -4;
      item.size = 85;
      track.addCue(item);
      return item;
    });
    return () => {
      for (const item of entries) track.removeCue(item);
    };
  }, [cues, show, local, failed]);

  async function save() {
    if (!valid || !canEdit || locked) return;
    await studio.action(async () => {
      const saved = await studioRequest<{ subtitleText: string }>(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "subtitles", text }),
      });
      edit(saved.subtitleText);
      await studio.reloadHistory();
      setMessage("Subtitles saved to this campaign.");
    });
  }
  async function render() {
    if (!file || !valid || locked || !job.approved) return;
    report(0);
    setMessage("");
    try {
      downloadBlob(
        await captionedMp4(file, cues, report),
        base + "-captioned.mp4",
      );
    } catch {
      setMessage(
        "This browser could not render the MP4. Download the original and the SRT subtitles, or try a recent version of Chrome.",
      );
    } finally {
      report(null);
    }
  }
  return (
    <>
      <div className={s.media}>
        {local || failed ? (
          <video
            ref={player}
            playsInline
            controls
            src={local || url}
            aria-label={t("Spoken ad preview")}
          />
        ) : (
          <span role="status">{t("Preparing your ad…")}</span>
        )}
        <button
          type="button"
          aria-pressed={show}
          className={s.compareButton}
          onClick={() => toggle(!show)}
        >
          <Captions size={16} />
          {t("Subtitles")} {show ? t("on") : t("off")}
        </button>
      </div>
      <div className={s.review}>
        {!job.approved ? (
          job.review?.status === "open" ? (
            <p>{t("Resolve the garment review before approving this ad.")}</p>
          ) : (
            <>
              <p>
                {t("Check the garment, speech and subtitles before approval.")}
              </p>
              {canEdit && (
                <button
                  type="button"
                  className={s.dark}
                  disabled={locked || analyzing || changed || !valid}
                  onClick={() => void studio.review(job, { action: "approve" })}
                >
                  <Check size={16} />
                  {t("Approve ad")}
                </button>
              )}
            </>
          )
        ) : (
          <>
            <button
              className={s.dark}
              type="button"
              disabled={locked || analyzing || !file || !valid || changed}
              onClick={render}
            >
              <Download size={15} />
              {progress === null
                ? t("Download captioned MP4")
                : "Rendering " + progress + "%"}
            </button>
            <button
              type="button"
              className={s.outline}
              disabled={locked || analyzing || !valid || changed}
              onClick={() =>
                downloadBlob(
                  new Blob([subtitleFile(cues)], {
                    type: "application/x-subrip;charset=utf-8",
                  }),
                  base + ".srt",
                )
              }
            >
              {t("Download SRT")}
            </button>
            <a className={s.outline} href={url + "&download=1"} download>
              {t("Original MP4")}
            </a>
          </>
        )}
      </div>
      {message && <p role="status">{message}</p>}
      <details className={s.subtitleEdit}>
        <summary>
          <Captions size={17} />
          {canEdit ? t("Edit subtitles") : t("Read subtitles")}
        </summary>
        <p>
          {analyzing
            ? t("Timing the subtitles…")
            : cues === job.subtitleCues
              ? t(
                  "Scribe v2 timed these subtitles to the voice. Review the words before approval.",
                )
              : t(
                  "Timing is estimated from the script and available audio pauses. Check it against the voice. Edits change the subtitles only.",
                )}
        </p>
        <label className={s.field}>
          {t("Subtitle text")}
          <textarea
            disabled={!canEdit || locked}
            maxLength={320}
            value={text}
            onChange={(e) => {
              edit(e.target.value);
              setMessage("");
            }}
          />
        </label>
        {canEdit && (
          <div className={s.review}>
            <button
              className={s.dark}
              type="button"
              disabled={!changed || !valid || locked}
              onClick={save}
            >
              {t("Save subtitles")}
            </button>
            <button
              className={s.outline}
              type="button"
              disabled={locked || !changed}
              onClick={() => edit(job.subtitleText || job.script || "")}
            >
              {t("Discard changes")}
            </button>
          </div>
        )}
        {changed && (
          <p>
            {t("Save or discard your edits before approving or downloading.")}
          </p>
        )}
      </details>
      {failed && (
        <p role="status">
          {t(
            "Video processing is unavailable here. Use the original MP4 and the script-timed SRT after approval.",
          )}
        </p>
      )}
    </>
  );
}

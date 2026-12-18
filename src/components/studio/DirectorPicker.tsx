"use client";
import { useLocale } from "@/components/Locale";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Check, MapPin, Pencil, Upload, X } from "lucide-react";
import { assetUrl } from "@/lib/brands/content";
import {
  cast,
  castMember,
  locations,
  locationPreset,
  type DirectorBrief,
} from "@/lib/brands/fashion-director";
import { accept, MAX } from "./StyleSelect";
import s from "./studio.module.css";
import d from "./director.module.css";

export type ReferenceKind = "model" | "location";
export type Choice = { id: string; place?: string; file?: File };
export function reference(
  workspace: string,
  kind: ReferenceKind,
  id: string,
  place?: string,
) {
  const preset = kind === "model" ? castMember(id) : locationPreset(id);
  if (preset) return { image: preset.image, label: preset.name };
  if (kind === "location" && id === "custom")
    return { image: "", label: place || "Custom setting" };
  return {
    image: assetUrl(workspace, id),
    label: kind === "model" ? "Your model" : "Your location",
  };
}

export function ReferenceCard({
  label,
  image,
  name,
  open,
  disabled,
}: {
  label: string;
  image: string;
  name: string;
  open?: () => void;
  disabled?: boolean;
}) {
  const { t } = useLocale();
  const content = (
    <>
      <span className={d.thumb}>
        {image ? (
          <Image
            src={image}
            alt=""
            unoptimized={!image.startsWith("/") || image.startsWith("/api/")}
            fill
            sizes="160px"
          />
        ) : (
          <MapPin size={25} />
        )}
        {open && (
          <i>
            <Pencil size={13} />
          </i>
        )}
      </span>
      <span className={d.referenceText}>
        <small>{label}</small>
        <b title={name}>{name}</b>
      </span>
    </>
  );
  return open ? (
    <button
      className={d.card}
      type="button"
      aria-label={t("Choose {label}, {name}", {
        label: label.toLowerCase(),
        name,
      })}
      disabled={disabled}
      onClick={open}
    >
      {content}
    </button>
  ) : (
    <div className={d.card}>{content}</div>
  );
}

export function DirectorPicker({
  kind,
  workspace,
  id,
  place,
  previous,
  onPick,
  onClose,
}: {
  kind: ReferenceKind;
  workspace: string;
  id: string;
  place?: string;
  previous: DirectorBrief[];
  onPick: (choice: Choice) => void;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const [custom, describe] = useState(place || "");
  const [error, warn] = useState("");
  const model = kind === "model";
  const presets = model ? cast : locations;
  const saved = Array.from(
    new Set(
      previous
        .map((brief) => brief[kind])
        .filter(
          (value) =>
            value !== "custom" && !presets.some((item) => item.id === value),
        ),
    ),
  );
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  function pickFile(file: File) {
    if (
      !file.size ||
      file.size > MAX ||
      !accept.split(",").includes(file.type)
    ) {
      warn("Choose one JPG, PNG or WebP image up to 3 MB.");
      return;
    }
    onPick({ id: "file", file });
  }
  return (
    <dialog
      className={d.picker}
      ref={dialog}
      onCancel={onClose}
      aria-labelledby="director-picker-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div>
        <header>
          <div>
            <h2 id="director-picker-title">
              {model ? t("Choose a model") : t("Choose a location")}
            </h2>
            <p>
              {model
                ? t(
                    "Use a studio portrait or upload a clear photo of an adult with their permission.",
                  )
                : t(
                    "Choose a setting for inspiration, describe a place or upload your own background photo.",
                  )}
            </p>
          </div>
          <button
            className={s.icon}
            type="button"
            aria-label={t("Close chooser")}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        <div className={d.scroll}>
          <div className={d.presetGrid} data-location={!model}>
            {presets.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={option.id === id}
                onClick={() => onPick({ id: option.id })}
              >
                <span>
                  <Image
                    src={option.image}
                    alt=""
                    fill
                    sizes="(max-width:550px) 42vw, 220px"
                  />
                  {option.id === id && (
                    <i>
                      <Check size={16} />
                    </i>
                  )}
                </span>
                <b>{t(option.name)}</b>
              </button>
            ))}
            {saved.map((savedId, index) => (
              <button
                key={savedId}
                type="button"
                aria-pressed={savedId === id}
                onClick={() => onPick({ id: savedId })}
              >
                <span>
                  <Image
                    src={assetUrl(workspace, savedId)}
                    alt=""
                    fill
                    unoptimized
                  />
                  {savedId === id && (
                    <i>
                      <Check size={16} />
                    </i>
                  )}
                </span>
                <b>
                  {t("Saved")} {model ? t("Model") : t("Location")} {index + 1}
                </b>
              </button>
            ))}
          </div>
          <label className={d.upload}>
            <Upload size={17} />
            {model ? t("Upload model photo") : t("Upload location photo")}
            <span>{t("JPG, PNG, WebP · 3 MB")}</span>
            <input
              aria-label={
                model ? t("Upload model photo") : t("Upload location photo")
              }
              type="file"
              accept={accept}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) pickFile(file);
                event.target.value = "";
              }}
            />
          </label>
          {error && (
            <p className={s.error} role="alert">
              {error}
            </p>
          )}
          {!model && (
            <form
              className={d.custom}
              onSubmit={(event) => {
                event.preventDefault();
                if (custom.trim())
                  onPick({ id: "custom", place: custom.trim() });
              }}
            >
              <input
                type="text"
                placeholder={t("A quiet beach at sunset…")}
                aria-label={t("Describe a location")}
                value={custom}
                maxLength={140}
                onChange={(event) => describe(event.target.value)}
              />
              <button
                type="submit"
                className={s.dark}
                disabled={!custom.trim()}
              >
                {t("Use location")}
              </button>
            </form>
          )}
        </div>
      </div>
    </dialog>
  );
}

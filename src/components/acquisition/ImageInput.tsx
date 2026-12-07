"use client";
import Image from "next/image";
import { PiecePicker } from "@/components/shopping/PiecePicker";
import { useEffect, useRef, useState } from "react";
import { compactImage, type Crop } from "@/components/shopping/client";
import { trackGrowth } from "@/lib/growth/client";

export function ImageInput({
  variant,
  prepared,
}: {
  variant: "picture" | "screenshot";
  prepared: (file: File | null) => void;
}) {
  const [source, setSource] = useState<File | null>(null);
  const [crop, setCrop] = useState<Crop>(
    variant === "picture" ? "all" : "center",
  );
  const [preview, setPreview] = useState("");
  const [message, setMessage] = useState("");
  const sequence = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(
    () => () => {
      sequence.current++;
    },
    [],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  async function prepare(input: File | Promise<File> | null, region: Crop) {
    const token = ++sequence.current;
    setPreview("");
    setMessage("");
    setSource(null);
    prepared(null);
    if (!input) return;
    setMessage("Preparing the image on this device…");
    try {
      const file = await input;
      const result = await compactImage(file, region);
      if (token !== sequence.current) return;
      setSource(file);
      setPreview(URL.createObjectURL(result));
      prepared(result);
      setMessage(
        "Preview ready. Only this area will be sent if you confirm permission and search.",
      );
      trackGrowth("tool_result");
    } catch (error) {
      if (token === sequence.current)
        setMessage(
          error instanceof Error ? error.message : "Choose another image.",
        );
    }
  }
  async function example() {
    const res = await fetch(
      variant === "picture"
        ? "/editorial/winter-edit.webp"
        : "/editorial/off-duty.webp",
    );
    if (!res.ok)
      throw new Error(
        "The example could not be loaded. Choose your own image.",
      );
    return new File([await res.blob()], "winter-edit.webp", {
      type: "image/webp",
    });
  }
  return (
    <div className="acquisition-image-input">
      <label className="shop-file">
        {variant === "picture" ? "Garment photo" : "Outfit screenshot"}
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => void prepare(e.target.files?.[0] ?? null, crop)}
        />
      </label>
      <button
        type="button"
        className="acquisition-link"
        onClick={() => {
          if (fileInput.current) fileInput.current.value = "";
          void prepare(example(), crop);
        }}
      >
        Try a WearBrief example
      </button>
      {variant === "screenshot" && (
        <label>
          Part of the screenshot
          <select
            value={crop}
            onChange={(e) => {
              const next = e.target.value as Crop;
              setCrop(next);
              if (source) void prepare(source, next);
            }}
            disabled={!source}
          >
            <option value="all">Full screenshot</option>
            <option value="top">Upper section</option>
            <option value="center">Middle section</option>
            <option value="bottom">Lower section</option>
          </select>
        </label>
      )}
      {variant === "screenshot" && source && (
        <PiecePicker
          file={source}
          onChange={(piece) => {
            if (!piece) {
              void prepare(source, crop);
              return;
            }
            setPreview(URL.createObjectURL(piece));
            prepared(piece);
            setMessage(
              "Preview ready. Confirm permission to search for the selected piece.",
            );
          }}
        />
      )}
      {preview && (
        <figure>
          <Image
            src={preview}
            unoptimized
            alt={
              variant === "picture"
                ? "Your garment image prepared for visual search"
                : "Selected portion of the outfit screenshot"
            }
            width={360}
            height={300}
          />
          <figcaption>Local search preview</figcaption>
        </figure>
      )}
      <p role="status" className="shop-hint">
        {message ||
          "JPEG, PNG or WebP, up to 10 MB. Preview an image here before searching."}
      </p>
    </div>
  );
}

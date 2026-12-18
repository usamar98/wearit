import Image from "next/image";
import type { Asset } from "@/lib/brands/content";
import { studioRequest } from "@/components/brands/useAdvancedStudioJobs";
import { motions, photos } from "./presets";
import s from "./studio.module.css";

export const MAX = 3 * 1024 * 1024;
export const accept = "image/webp,image/jpeg,image/png";
export async function upload(
  workspace: string,
  file: File,
  name: string,
  kind: "model" | "product" | "location",
) {
  if (file.size > MAX || !file.size)
    throw new Error("Choose a JPG, PNG or WebP image under 3 MB.");
  const form = new FormData();
  form.append("kind", kind);
  form.append("name", name);
  form.append("file", file);
  form.append("permission", "yes");
  return studioRequest<Asset>("/api/brands/assets?workspace=" + workspace, {
    method: "POST",
    body: form,
  });
}

export function StyleSelect({
  mode,
  selected,
  disabled,
  onChange,
}: {
  mode: "photo" | "video";
  selected: string;
  disabled: boolean;
  onChange: (id: string) => void;
}) {
  const options = mode === "photo" ? photos : motions;
  return (
    <div
      className={s.choices}
      role="group"
      aria-label={mode === "photo" ? "Photo style" : "Camera movement"}
    >
      <b>
        {mode === "photo" ? "Style" : "Motion"}{" "}
        <span>{options.find((p) => p.id === selected)?.label}</span>
      </b>
      <div>
        {options.map((p) => (
          <button
            type="button"
            key={p.id}
            aria-label={p.label}
            aria-pressed={p.id === selected}
            title={p.label}
            onClick={() => onChange(p.id)}
            disabled={disabled}
          >
            <Image
              alt=""
              src={p.image}
              fill
              sizes="90px"
              style={{ objectPosition: p.focus }}
            />
          </button>
        ))}
      </div>
    </div>
  );
}

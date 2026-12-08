"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { assetUrl } from "@/lib/brands/content";
import { saveWorkspace } from "@/lib/brands/merchant-journey";
import styles from "./campaign-photo-picker.module.css";
import { useHydrated } from "./useHydrated";

type Props = {
  workspace: string;
  campaign: string;
  photos: readonly { id: string; name: string }[];
  selected?: string;
};

export function CampaignPhotoPicker({ workspace, campaign, photos, selected }: Props) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [choice, setChoice] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState("");
  const photo = photos.find(item => item.id === (choice || selected)) ?? photos[0];
  if (!photo) return null;
  const current = photo.id === selected;

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!photo || current || saving || refreshing) return;
    setError("");
    setSaving(true);
    try {
      await saveWorkspace({ action: "selectCampaignPhoto", workspace, campaign, asset: photo.id });
      startRefresh(() => router.refresh());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The photo could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return <form className={styles.picker} onSubmit={confirm}>
    <div className={styles.preview}>
      <Image src={assetUrl(workspace, photo.id)} alt={photo.name} width={56} height={68} unoptimized />
      <label>
        Campaign photo
        <select value={photo.id} disabled={!hydrated || saving || refreshing} onChange={event => {
          setChoice(event.target.value);
          setError("");
        }}>
          {photos.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
    </div>
    <button className="brand-plain" type="submit" disabled={!hydrated || current || saving || refreshing}>
      {saving || refreshing ? "Saving photo…" : current ? "Approved for this campaign" : "Approve this photo"}
    </button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

"use client";
/* eslint-disable @next/next/no-img-element -- Private media, transient previews and third-party thumbnails load directly without the Next image cache. */
import { useEffect, useState } from "react";
import { Download, Heart, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Compare from "./Compare";
import { trackGrowth } from "@/lib/growth/client";
import { message, postJson, requestJson } from "./client";
type ResultData = {
  status: string;
  message: string | null;
  hasOriginal: boolean;
};
export default function Result({ id }: { id: string }) {
  const router = useRouter();
  const [job, setJob] = useState<ResultData | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("My fitting");
  const [collections, setCollections] = useState<
    { id: string; name: string }[]
  >([]);
  const [chosen, setChosen] = useState("");
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let pause = 2200;
    let failures = 0;
    async function poll() {
      try {
        const result = await requestJson<ResultData>("/api/try-on/" + id);
        if (!live) return;
        setJob(result);
        if (result.status === "completed") trackGrowth("tryon_completed", id);
        setError("");
        failures = 0;
        if (["created", "submitting", "processing"].includes(result.status)) {
          timer = setTimeout(poll, pause);
          pause = Math.min(9000, pause * 1.3);
        }
      } catch (e) {
        if (!live) return;
        setError(message(e));
        failures++;
        if (failures < 3) timer = setTimeout(poll, 4000 * failures);
      }
    }
    void poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [id, attempt]);
  useEffect(() => {
    if (job?.status === "completed")
      requestJson<{ collections: { id: string; name: string }[] }>(
        "/api/wardrobe",
      )
        .then((data) => setCollections(data.collections))
        .catch(() => {});
  }, [job?.status]);
  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      const collectionId =
        chosen ||
        (
          await postJson<{ id: string }>("/api/wardrobe", {
            action: "create",
            name,
          })
        ).id;
      setChosen(collectionId);
      await postJson("/api/wardrobe", {
        action: "addResult",
        id: collectionId,
        resultId: id,
      });
      trackGrowth("outfit_saved", collectionId + "/" + id);
      router.push("/saved?collection=" + collectionId);
    } catch (e) {
      setError(message(e));
    } finally {
      setSaving(false);
    }
  }
  const done = job?.status === "completed";
  return (
    <section className="page-shell room-page">
      <header className="room-heading">
        <p className="eyebrow">YOUR FITTING</p>
        <h1>{done ? "The reveal." : "Your fitting in progress."}</h1>
      </header>
      {done ? (
        <div className="room-grid">
          <div className="room-figure">
            {job.hasOriginal ? (
              <Compare
                before={"/api/try-on/" + id + "?media=before"}
                after={"/api/try-on/" + id + "?media=after"}
              />
            ) : (
              <img
                className="room-output"
                src={"/api/try-on/" + id + "?media=after"}
                alt="Your finished fitting"
              />
            )}
          </div>
          <div className="room-panel">
            <h2>Keep this look</h2>
            <p>Save your fitting to a collection, or download the image.</p>
            <label className="room-field">
              Collection
              <select
                value={chosen}
                onChange={(e) => setChosen(e.target.value)}
              >
                <option value="">Create a collection</option>
                {collections.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            {!chosen && (
              <label className="room-field">
                Collection name
                <input
                  value={name}
                  maxLength={80}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            <div className="room-actions">
              <button
                className="button"
                disabled={saving || (!chosen && !name.trim())}
                onClick={save}
              >
                <Heart size={17} />
                Save fitting
              </button>
              <a
                className="button secondary"
                href={"/api/try-on/" + id + "?media=download"}
                download
              >
                <Download size={16} />
                Download
              </a>
            </div>
            <p className="room-fine">
              This simulation shows appearance. Use the retailer’s size guide
              for fit.
            </p>
          </div>
        </div>
      ) : (
        <div className="room-panel room-progress">
          {(!job ||
            ["created", "submitting", "processing"].includes(job.status)) && (
            <LoaderCircle className="room-spin" size={30} />
          )}
          <h2>
            {job?.status === "review"
              ? "Confirming your fitting"
              : job?.status === "failed"
                ? "This fitting could not finish"
                : job?.status === "processing"
                  ? "Fitting your garment"
                  : "Connecting to the fitting room"}
          </h2>
          <p>
            {job?.message ||
              "You can return to this page from your fitting history."}
          </p>
          <div className="room-actions">
            <button
              className="button secondary"
              onClick={() => setAttempt((n) => n + 1)}
            >
              Check status
            </button>
            <Link className="button secondary" href="/try-on">
              Fitting room
            </Link>
          </div>
        </div>
      )}
      {error && (
        <p className="room-notice" role="status">
          {error}
        </p>
      )}
    </section>
  );
}

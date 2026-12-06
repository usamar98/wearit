"use client";
/* eslint-disable @next/next/no-img-element -- Private media, transient previews and third-party thumbnails load directly without the Next image cache. */
import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraIcon,
  ImagePlus,
  LockKeyhole,
  Shirt,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Compare from "./Compare";
import {
  FetchProblem,
  message,
  postJson,
  preparePhoto,
  requestJson,
} from "./client";
import type { Product } from "@/lib/wardrobe/rules";
type History = { id: string; status: string; created_at: string };
type Photo = {
  id: string;
  purpose: "portrait" | "garment";
  created_at: string;
};
type Chosen = { blob: Blob; preview: string; name: string };
function Upload({
  purpose,
  photo,
  onChoose,
}: {
  purpose: "portrait" | "garment";
  photo: Chosen | null;
  onChoose: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const Icon = purpose === "portrait" ? Camera : Shirt;
  return (
    <div className="room-upload">
      <button
        className="room-upload-target"
        type="button"
        onClick={() => input.current?.click()}
      >
        {photo ? (
          <img src={photo.preview} alt={"Selected " + purpose} />
        ) : (
          <Icon size={26} strokeWidth={1.4} />
        )}
        <strong>
          {purpose === "portrait" ? "Your photo" : "Garment photo"}
        </strong>
        <small>{photo ? "Change photo" : "Choose an image"}</small>
      </button>
      <input
        ref={input}
        hidden
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={"Select " + purpose}
        onChange={(e) => {
          if (e.target.files?.[0]) onChoose(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={camera}
        hidden
        type="file"
        capture={purpose === "portrait" ? "user" : "environment"}
        accept="image/*"
        aria-label={"Photograph " + purpose}
        onChange={(e) => {
          if (e.target.files?.[0]) onChoose(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <button
        className="room-link room-camera"
        onClick={() => camera.current?.click()}
      >
        <CameraIcon size={14} /> Use camera
      </button>
    </div>
  );
}
export default function FittingRoom({ offer }: { offer?: string }) {
  const router = useRouter();
  const [portrait, setPortrait] = useState<Chosen | null>(null);
  const [garment, setGarment] = useState<Chosen | null>(null);
  const [useOffer, setUseOffer] = useState(Boolean(offer));
  const [product, setProduct] = useState<Product | null>(null);
  const [category, setCategory] = useState("auto");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [authNeeded, setAuthNeeded] = useState(false);
  const [jobs, setJobs] = useState<History[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [status, setStatus] = useState("");
  const jobId = useRef<string | null>(null);
  useEffect(() => {
    return () => {
      if (portrait) URL.revokeObjectURL(portrait.preview);
    };
  }, [portrait]);
  useEffect(() => {
    return () => {
      if (garment) URL.revokeObjectURL(garment.preview);
    };
  }, [garment]);
  useEffect(() => {
    let live = true;
    Promise.all([
      requestJson<{ jobs: History[] }>("/api/try-on"),
      requestJson<{ photos: Photo[] }>("/api/uploads"),
    ])
      .then(([history, library]) => {
        if (live) {
          setJobs(history.jobs);
          setPhotos(library.photos);
        }
      })
      .catch(() => {});
    if (offer)
      requestJson<{ product: Product }>(
        "/api/wardrobe?offer=" + encodeURIComponent(offer),
      )
        .then((data) => {
          if (live) setProduct(data.product);
        })
        .catch((error) => {
          if (live) {
            setNotice(message(error));
            setUseOffer(false);
          }
        });
    return () => {
      live = false;
    };
  }, [offer]);
  async function choose(file: File, target: "portrait" | "garment") {
    try {
      setNotice("");
      const blob = await preparePhoto(file);
      const value = {
        blob,
        preview: URL.createObjectURL(blob),
        name: file.name,
      };
      (target === "portrait" ? setPortrait : setGarment)(value);
      jobId.current = null;
    } catch (error) {
      setNotice(message(error));
    }
  }
  async function fit() {
    if (busy) return;
    if (!portrait || (!useOffer && !garment)) {
      setNotice("Choose a portrait and a garment to begin.");
      return;
    }
    if (!consent) {
      setNotice("Confirm photo permission and processing consent to continue.");
      return;
    }
    setBusy(true);
    setNotice("");
    setAuthNeeded(false);
    try {
      const upload = (chosen: Chosen, purpose: string) =>
        requestJson<{ id: string }>("/api/uploads", {
          method: "POST",
          headers: {
            "Content-Type": "image/jpeg",
            "x-photo-consent": "yes",
            "x-image-purpose": purpose,
          },
          body: chosen.blob,
        });
      setStatus("Preparing your fitting…");
      const id = jobId.current ?? crypto.randomUUID();
      jobId.current = id;
      // A lost submit response can be recovered by the same job URL.
      const prev = await fetch("/api/try-on/" + id, { cache: "no-store" });
      if (prev.ok) {
        router.push("/try-on/" + id);
        return;
      }
      if (prev.status === 401 || prev.status === 503)
        throw new FetchProblem(
          (await prev.json()).error || "Sign in to use the fitting room.",
          prev.status,
        );
      const [person, item] = await Promise.all([
        upload(portrait, "portrait"),
        !useOffer && garment
          ? upload(garment, "garment")
          : Promise.resolve(null),
      ]);
      setStatus("Starting your fitting…");
      await postJson("/api/try-on", {
        id,
        portraitId: person.id,
        ...(useOffer ? { offerId: offer } : { garmentId: item?.id }),
        category,
        consent: true,
      });
      router.push("/try-on/" + id);
    } catch (error) {
      setNotice(message(error));
      setAuthNeeded(error instanceof FetchProblem && error.status === 401);
    } finally {
      setBusy(false);
      setStatus("");
    }
  }
  async function deletePhoto(id: string) {
    try {
      await requestJson("/api/uploads?id=" + id, { method: "DELETE" });
      setPhotos(photos.filter((photo) => photo.id !== id));
      setNotice("Photo deleted.");
    } catch (error) {
      setNotice(message(error));
    }
  }
  return (
    <section className="page-shell room-page">
      <header className="room-heading">
        <p className="eyebrow">VIRTUAL TRY-ON</p>
        <h1>Your fitting room.</h1>
        <p>See a garment on you before you shop.</p>
      </header>
      <div className="room-grid">
        <div className="room-panel">
          <h2>Style your preview</h2>
          <p>Use a clear, well-lit portrait and a photo of one garment.</p>
          <div className="room-uploads">
            <Upload
              purpose="portrait"
              photo={portrait}
              onChoose={(file) => void choose(file, "portrait")}
            />
            {useOffer ? (
              <div className="room-selected">
                {product?.image && (
                  <img src={product.image} alt="Selected shopping garment" />
                )}
                <strong>{product?.title ?? "Selected garment"}</strong>
                <button
                  className="room-link"
                  onClick={() => {
                    setUseOffer(false);
                    jobId.current = null;
                  }}
                >
                  Use my own photo
                </button>
              </div>
            ) : (
              <Upload
                purpose="garment"
                photo={garment}
                onChoose={(file) => void choose(file, "garment")}
              />
            )}
          </div>
          <label className="room-field">
            Garment category
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                jobId.current = null;
              }}
            >
              <option value="auto">Detect automatically</option>
              <option value="tops">Top</option>
              <option value="bottoms">Bottoms</option>
              <option value="one-pieces">Dress or one-piece</option>
            </select>
          </label>
          <label className="room-consent">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              I have permission to use these photos and agree to let WearIt and
              FASHN process them for this fitting.
            </span>
          </label>
          <button className="button" onClick={fit} disabled={busy}>
            <ImagePlus size={17} />
            {busy ? status : "Generate fitting · 1 try-on credit"}
          </button>
          {notice && (
            <p role="status" className="room-notice">
              {notice}{" "}
              {authNeeded && (
                <Link
                  href={
                    "/login?next=" +
                    encodeURIComponent(
                      "/try-on" + (offer ? "?offer=" + offer : ""),
                    )
                  }
                >
                  Sign in
                </Link>
              )}
            </p>
          )}
          <p className="room-note">
            <LockKeyhole size={15} /> Your photos stay in your private library
            until you delete them.
          </p>
        </div>
        <figure className="room-figure">
          <Compare
            before="/editorial/fitting-before.webp"
            after="/editorial/fitting-after.webp"
          />
          <figcaption>Illustrative preview · Drag to compare</figcaption>
        </figure>
      </div>
      <p className="room-fine">
        A virtual fitting simulates appearance. Check the retailer’s sizing and
        fit guide before ordering.
      </p>
      {jobs.length > 0 && (
        <div className="room-history">
          <h2>Fitting history</h2>
          {jobs.map((job) => (
            <Link href={"/try-on/" + job.id} key={job.id}>
              {new Date(job.created_at).toLocaleDateString()} fitting{" "}
              <span>{job.status}</span>
            </Link>
          ))}
        </div>
      )}
      {photos.length > 0 && (
        <details className="room-photos">
          <summary>Manage uploaded photos ({photos.length})</summary>
          <div className="room-photo-list">
            {photos.map((photo) => (
              <div key={photo.id}>
                <img
                  src={"/api/uploads?id=" + photo.id}
                  alt={photo.purpose}
                  loading="lazy"
                />
                <button
                  className="room-link"
                  onClick={() => deletePhoto(photo.id)}
                >
                  Delete {photo.purpose}
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}

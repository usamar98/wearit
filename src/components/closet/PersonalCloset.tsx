"use client";
/* eslint-disable @next/next/no-img-element -- Private closet photos load from the authenticated media route. */
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Footprints,
  Handbag,
  Pin,
  Plus,
  Shirt,
  Tag,
} from "lucide-react";
import {
  closetCategories,
  type ClosetCategory,
  type ClosetGarment,
} from "@/lib/closet/types";
import {
  FetchProblem,
  message,
  preparePhoto,
  requestJson,
} from "@/components/wardrobe/client";

const garmentIcons = {
  tops: Shirt,
  bottoms: Tag,
  "one-pieces": Tag,
  shoes: Footprints,
  bags: Handbag,
  accessories: Tag,
};
export default function PersonalCloset() {
  const [garments, setGarments] = useState<ClosetGarment[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "guest" | "error">(
    "loading",
  );
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<ClosetCategory>("tops");
  const [photo, setPhoto] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const requestId = useRef("");
  const lock = useRef(false);

  useEffect(() => {
    let live = true;
    requestJson<{ garments: ClosetGarment[] }>("/api/closet")
      .then((data) => {
        if (live) {
          setGarments(data.garments);
          setStatus("ready");
        }
      })
      .catch((error) => {
        if (!live) return;
        setStatus(
          error instanceof FetchProblem && error.status === 401
            ? "guest"
            : "error",
        );
        setNotice(message(error));
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (lock.current || !name.trim() || (photo && !consent)) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      const data = new FormData();
      requestId.current ||= crypto.randomUUID();
      data.set("id", requestId.current);
      data.set("name", name.trim());
      data.set("category", category);
      if (photo) {
        data.set("photo", await preparePhoto(photo), "closet.jpg");
        data.set("consent", "yes");
      }
      const { garment } = await requestJson<{ garment: ClosetGarment }>(
        "/api/closet",
        { method: "POST", body: data },
      );
      setGarments((previous) => [
        garment,
        ...previous.filter((item) => item.id !== garment.id),
      ]);
      requestId.current = "";
      setName("");
      setPhoto(null);
      setConsent(false);
      if (fileInput.current) fileInput.current.value = "";
      setNotice(garment.name + " added to your closet.");
    } catch (error) {
      setNotice(message(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function remove(garment: ClosetGarment) {
    if (
      lock.current ||
      !window.confirm(
        "Remove " + garment.name + " from your closet and its saved looks?",
      )
    )
      return;
    lock.current = true;
    setBusy(true);
    try {
      await requestJson("/api/closet?id=" + garment.id, { method: "DELETE" });
      setGarments((previous) =>
        previous.filter((item) => item.id !== garment.id),
      );
      setSelected((previous) => previous.filter((id) => id !== garment.id));
      setNotice(garment.name + " removed.");
    } catch (error) {
      setNotice(message(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="page-shell room-page closet-page">
      <header className="room-heading">
        <h1>My closet.</h1>
        <p>
          Pin what you own, then shop for the pieces your outfit still needs.
        </p>
        <Link className="room-link" href="/saved">
          View saved looks <ArrowUpRight size={15} />
        </Link>
      </header>
      {status === "loading" && <p role="status">Opening your closet…</p>}
      {status === "guest" && (
        <div className="room-panel">
          <h2>Keep your wardrobe here</h2>
          <p>Sign in to add your clothes and use them in saved outfits.</p>
          <Link className="button" href="/login?next=/closet">
            Sign in to open my closet
          </Link>
        </div>
      )}
      {status === "error" && (
        <div className="room-panel">
          <h2>Your closet is unavailable</h2>
          <p role="status">{notice}</p>
          <div className="room-actions">
            <button
              className="room-link"
              onClick={() => {
                setStatus("loading");
                setAttempt(attempt + 1);
              }}
            >
              Try again
            </button>
            <Link className="button secondary" href="/builder">
              Draft a look on this device
            </Link>
          </div>
        </div>
      )}
      {status === "ready" && (
        <div className="closet-layout">
          <form
            className="room-panel closet-entry"
            onSubmit={add}
            onChange={() => {
              requestId.current = "";
            }}
          >
            <h2>Add a garment</h2>
            <fieldset disabled={busy}>
              <label className="room-field">
                Garment name
                <input
                  required
                  maxLength={80}
                  value={name}
                  placeholder="Black linen trousers"
                  onChange={(event) => setName(event.target.value)}
                />
              </label>
              <label className="room-field">
                Category
                <select
                  value={category}
                  onChange={(event) =>
                    setCategory(event.target.value as ClosetCategory)
                  }
                >
                  {closetCategories.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="room-field">
                Private photo (optional)
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    setPhoto(event.target.files?.[0] ?? null);
                    setConsent(false);
                  }}
                />
              </label>
              {photo && (
                <label className="room-consent">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                  />
                  I have permission to save this photo in my private closet.
                </label>
              )}
              <button
                className="button"
                disabled={!name.trim() || Boolean(photo && !consent)}
              >
                <Plus size={16} />
                Add to closet
              </button>
            </fieldset>
          </form>
          <div className="closet-rail">
            <div className="closet-rail-head">
              <h2>
                Your garments <small>({garments.length})</small>
              </h2>
              <Link
                className="button secondary"
                href={
                  selected.length
                    ? "/builder?pins=" + selected.join(",")
                    : "/builder"
                }
              >
                Complete my look{" "}
                {selected.length > 0 && "(" + selected.length + ")"}{" "}
                <ArrowUpRight size={16} />
              </Link>
            </div>
            {notice && (
              <p role="status" className="room-notice">
                {notice}
              </p>
            )}
            {!garments.length && (
              <div className="room-empty">
                <Shirt size={32} strokeWidth={1.2} />
                <h3>Start with one piece you own.</h3>
                <p>A name and category are enough to pin it to an outfit.</p>
              </div>
            )}
            {garments.length > 0 && (
              <>
                <p>Select up to 12 pieces to take into Complete My Look.</p>
                <div className="closet-tiles">
                  {garments.map((item) => {
                    const pinned = selected.includes(item.id);
                    const GarmentIcon = garmentIcons[item.category];
                    return (
                      <article key={item.id} className="closet-tile">
                        <div className="closet-swatch">
                          {item.photoId ? (
                            <img
                              src={"/api/closet?id=" + item.id + "&media=photo"}
                              alt={item.name}
                              loading="lazy"
                            />
                          ) : (
                            <GarmentIcon
                              size={42}
                              strokeWidth={1}
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <small>{item.category}</small>
                        <h3>{item.name}</h3>
                        <button
                          className="button secondary"
                          type="button"
                          aria-pressed={pinned}
                          disabled={!pinned && selected.length >= 12}
                          onClick={() =>
                            setSelected((previous) =>
                              pinned
                                ? previous.filter((id) => id !== item.id)
                                : [...previous, item.id],
                            )
                          }
                        >
                          {pinned ? <Check size={14} /> : <Pin size={14} />}{" "}
                          {pinned ? "Pinned" : "Pin to look"}
                        </button>
                        <button
                          className="room-link"
                          disabled={busy}
                          onClick={() => void remove(item)}
                        >
                          Remove
                        </button>
                      </article>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

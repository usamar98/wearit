"use client";

import { useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { ArrowUpRight } from "lucide-react";
import { publicAdRecord } from "@/lib/brands/public-radar";
import css from "./PublicRadar.module.css";

type Note = { href: string; note: string };
const storageKey = "wearit-public-ad-notebook-v1";
const changed = "wearit-public-ad-notebook-change";
function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener(changed, update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener(changed, update);
  };
}
function snapshot() {
  try { return localStorage.getItem(storageKey) || "[]"; } catch { return "[]"; }
}
function readNotes(raw: string | null): Note[] {
  try {
    const rows: unknown = JSON.parse(raw || "[]");
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, 25).flatMap((row) => {
      if (typeof row?.href !== "string" || typeof row?.note !== "string") return [];
      const ad = publicAdRecord(row.href);
      return ad ? [{ href: ad.href, note: row.note.slice(0, 300) }] : [];
    });
  } catch { return []; }
}

export function PublicRadarNotebook() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const notes = useMemo(() => readNotes(raw), [raw]);
  const [notice, setNotice] = useState("");
  function write(rows: Note[], message: string) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(rows));
      window.dispatchEvent(new Event(changed));
      setNotice(message);
      return true;
    } catch {
      setNotice("Your browser could not save this change. Allow site storage or copy the reference to your notes.");
      return false;
    }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const ad = publicAdRecord(String(data.get("url") || "").trim());
    if (!ad) {
      setNotice("Paste a link to an individual ad or campaign video. You can copy the original source link from any result.");
      return;
    }
    const previous = readNotes(snapshot());
    const remaining = previous.filter((entry) => entry.href !== ad.href);
    if (remaining.length >= 25) {
      setNotice("Your notebook holds 25 references. Remove one before adding another.");
      return;
    }
    const note = String(data.get("note") || "").trim().slice(0, 300);
    if (write([{ href: ad.href, note }, ...remaining], ad.label + " saved.")) form.reset();
  }
  return (
    <section className={css.notebook} aria-labelledby="radar-notebook">
      <div>
        <h2 id="radar-notebook">Your ad notebook</h2>
        <p>Keep a source link and a note about its hook, styling or offer. References stay in this browser.</p>
      </div>
      <noscript>Turn on JavaScript to save references on this device.</noscript>
      {raw !== null && (
        <div className={css.notebookBody}>
          <form onSubmit={save} aria-label="Save an ad reference">
            <label>Ad library link<input type="url" name="url" placeholder="https://…" maxLength={2048} required /></label>
            <label>Creative note <small>(optional)</small><textarea name="note" rows={2} maxLength={300} /></label>
            <button type="submit" className={css.primary}>Save reference</button>
          </form>
          <p role="status">{notice}</p>
          {notes.length > 0 && (
            <ul className={css.noteList} aria-label="Saved ad references">
              {notes.map(({ href, note }) => {
                const label = publicAdRecord(href)!.label;
                return (
                <li key={href}>
                  <a href={href} rel="noreferrer">{label} <ArrowUpRight size={14} aria-hidden="true" /></a>
                  <button type="button" aria-label={"Remove " + label}
                    onClick={() => write(readNotes(snapshot()).filter((r) => r.href !== href), "Reference removed.")}>Remove</button>
                  {note && <p>{note}</p>}
                </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

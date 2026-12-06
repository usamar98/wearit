"use client";
/* eslint-disable @next/next/no-img-element -- The source is a temporary, on-device file URL. */
import { useEffect, useRef, useState } from "react";
import { compactImage } from "./client";
import "./piece-picker.css";

export function PiecePicker({
  file,
  onChange,
}: {
  file: File;
  onChange: (cropped: File | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [applied, setApplied] = useState(false);
  const [center, setCenter] = useState({ x: 0.5, y: 0.5 });
  const [size, setSize] = useState(0.45);
  const image = useRef<HTMLImageElement>(null);
  const [previousFile, setPreviousFile] = useState(file);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const work = useRef<AbortController | null>(null);
  if (file !== previousFile) {
    setPreviousFile(file);
    setApplied(false);
    setOpen(false);
    setBusy(false);
    setNotice("");
    setCenter({ x: 0.5, y: 0.5 });
    setSize(0.45);
  }
  useEffect(() => {
    const controller = new AbortController();
    work.current = controller;
    return () => controller.abort();
  }, [file]);
  useEffect(() => {
    if (!open || !image.current) return;
    const url = URL.createObjectURL(file);
    image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file, open]);
  const left = Math.max(0, Math.min(1 - size, center.x - size / 2));
  const top = Math.max(0, Math.min(1 - size, center.y - size / 2));
  async function apply() {
    const signal = work.current?.signal;
    setBusy(true);
    setNotice("");
    try {
      const crop = await compactImage(file, {
        x: left,
        y: top,
        width: size,
        height: size,
      });
      if (signal?.aborted) return;
      onChange(crop);
      setApplied(true);
      setOpen(false);
      setNotice("This piece is selected for your next search.");
    } catch (error) {
      if (!signal?.aborted)
        setNotice(
          error instanceof Error ? error.message : "Choose another image.",
        );
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }
  return (
    <div className="piece-picker">
      <button
        type="button"
        className="room-link"
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen(!open)}
      >
        {open
          ? "Close piece selector"
          : applied
            ? "Change selected piece"
            : "Select a piece in the photo"}
      </button>
      {open && (
        <fieldset disabled={busy}>
          <legend>Choose the piece to search</legend>
          <p>Tap the garment or move the frame with the arrow keys.</p>
          <button
            type="button"
            className="piece-frame"
            aria-label="Position garment selection"
            onClick={(event) => {
              if (!event.detail) return;
              const box = event.currentTarget.getBoundingClientRect();
              setCenter({
                x: (event.clientX - box.left) / box.width,
                y: (event.clientY - box.top) / box.height,
              });
            }}
            onKeyDown={(event) => {
              const move = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              }[event.key];
              if (!move) return;
              event.preventDefault();
              setCenter((point) => ({
                x: Math.min(1, Math.max(0, point.x + 0.04 * move[0])),
                y: Math.min(1, Math.max(0, point.y + 0.04 * move[1])),
              }));
            }}
          >
            <img ref={image} alt="Photo with adjustable selection frame" />
            <span
              style={{
                left: left * 100 + "%",
                top: top * 100 + "%",
                width: size * 100 + "%",
                height: size * 100 + "%",
              }}
            />
          </button>
          <label>
            Frame size
            <input
              type="range"
              min="12"
              max="95"
              value={Math.round(size * 100)}
              onChange={(event) => setSize(Number(event.target.value) / 100)}
            />
          </label>
          <button type="button" className="button secondary" onClick={apply}>
            {busy ? "Preparing piece…" : "Use this piece"}
          </button>
        </fieldset>
      )}
      {applied && (
        <button
          type="button"
          className="room-link"
          disabled={busy}
          onClick={() => {
            onChange(null);
            setApplied(false);
            setOpen(false);
            setNotice("");
          }}
        >
          Clear selected piece
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}

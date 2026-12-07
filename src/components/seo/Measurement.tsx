"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { growthEnabled } from "@/lib/growth/events";
import {
  mayMeasure,
  privacySignal,
  readCookie,
  setMeasurement,
  trackGrowth,
} from "@/lib/growth/client";
export function Measurement() {
  const path = usePathname();
  const [open, setOpen] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    if (!growthEnabled) return;
    if (privacySignal()) {
      if (
        readCookie("wearit_visitor") ||
        readCookie("wearit_measure") === "yes"
      )
        void setMeasurement(false).catch(() => {});
      return;
    }
    trackGrowth("landing_visit");
  }, [path]);
  if (!growthEnabled) return null;
  async function choose(allow: boolean) {
    try {
      await setMeasurement(allow);
      if (allow) trackGrowth("landing_visit");
      setMessage(
        mayMeasure()
          ? "Optional measurement is on."
          : "Optional measurement is off.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Try again later.");
    }
  }
  return (
    <div className="measure-control">
      <button
        type="button"
        onClick={() => {
          setOpen(!open);
          setMessage(
            mayMeasure()
              ? "Optional measurement is on."
              : "Optional measurement is off.",
          );
        }}
        aria-expanded={open}
      >
        Privacy choices
      </button>
      {open && (
        <div>
          <p>
            Allow WearBrief to measure visits, tool use and membership conversions.
            When configured, Google Analytics receives a pseudonymous identifier,
            the action name and the public page label.
          </p>
          <button type="button" onClick={() => void choose(true)}>
            Allow measurement
          </button>{" "}
          <button type="button" onClick={() => void choose(false)}>
            Turn off and remove WearBrief visit history
          </button>
          <p role="status">{message}</p>
        </div>
      )}
    </div>
  );
}

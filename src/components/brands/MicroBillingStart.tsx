"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveWorkspace } from "@/lib/brands/merchant-journey";

export default function MicroBillingStart({ plan }: { plan: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function start() {
    setBusy(true);
    setError("");
    try {
      const { id } = await saveWorkspace({ action: "ensureFirstWorkspace" });
      router.replace("/brands/billing?workspace=" + encodeURIComponent(id) + (plan ? "&plan=" + plan + "#offer-" + plan : ""));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open billing. Try again.");
      setBusy(false);
    }
  }
  return <div><p>Create your private workspace to choose a plan and manage billing.</p>
    <button className="brand-primary" disabled={busy} onClick={start}>{busy ? "Opening billing…" : "Continue to billing"}</button>
    {error && <p role="alert">{error}</p>}</div>;
}

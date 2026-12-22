"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { disconnectPolar, startPolarConnect } from "@/lib/api";
import { polarMessage, polarResultCode } from "@/lib/polar-connect";

export function PolarButtons({ connected, broken }: { connected: boolean; broken: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      window.location.assign(await startPolarConnect(createClient()));
    } catch (e) {
      setError(polarMessage(polarResultCode(e instanceof Error ? e.message : ""))!.text);
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError(null);
    try {
      await disconnectPolar(createClient());
      router.replace("/instellingen#koppelingen");
      router.refresh();
    } catch {
      setError("Ontkoppelen is niet gelukt. Probeer het opnieuw.");
    }
    setBusy(false);
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {(!connected || broken) && (
        <button type="button" onClick={connect} disabled={busy} className="btn btn-primary btn-sm">
          {connected ? "Opnieuw koppelen" : "Polar koppelen"}
        </button>
      )}
      {connected && (
        <button type="button" onClick={disconnect} disabled={busy} className="btn btn-danger btn-sm">
          Koppeling verwijderen
        </button>
      )}
      {error && (
        <p role="alert" className="w-full text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

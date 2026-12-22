"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { disconnectOAuth, startOAuthConnect } from "@/lib/api";
import { connectMessage, connectResultCode, type OAuthSource } from "@/lib/oauth-connect";

export function OAuthButtons({ source, connected, broken }: { source: OAuthSource; connected: boolean; broken: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      window.location.assign(await startOAuthConnect(createClient(), source.id));
    } catch (e) {
      setError(connectMessage(source, connectResultCode(e instanceof Error ? e.message : ""))!.text);
      setBusy(false);
    }
  }

  async function disconnect(wipe: boolean) {
    setBusy(true);
    setError(null);
    try {
      await disconnectOAuth(createClient(), source.id, wipe);
      setAsking(false);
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
          {connected ? "Opnieuw koppelen" : `${source.label} koppelen`}
        </button>
      )}
      {connected && !asking && (
        <button
          type="button"
          onClick={() => (source.canWipe ? setAsking(true) : disconnect(false))}
          disabled={busy}
          className="btn btn-danger btn-sm"
        >
          Koppeling verwijderen
        </button>
      )}
      {connected && asking && (
        <div className="w-full rounded-xl border border-zinc-200/70 bg-zinc-50/60 p-4">
          <p className="text-sm text-zinc-700">
            Wat moet er gebeuren met de activiteiten die uit {source.label} kwamen? Wissen kun je niet ongedaan maken.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => disconnect(false)} disabled={busy} className="btn btn-secondary btn-sm">
              Bewaren in Rondje
            </button>
            <button type="button" onClick={() => disconnect(true)} disabled={busy} className="btn btn-danger btn-sm">
              Ook wissen
            </button>
            <button type="button" onClick={() => setAsking(false)} disabled={busy} className="btn btn-ghost btn-sm">
              Annuleren
            </button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="w-full text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

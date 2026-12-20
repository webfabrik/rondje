"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { syncGarminNow } from "@/lib/api";

/**
 * Nu ophalen bij je gekoppelde bronnen (nu alleen Garmin). Twee vormen:
 * - "icon": rond knopje in de kopbalk/zijbalk; de uitkomst verschijnt kort als melding.
 * - "button": gewone knop met tekst (Jij-pagina); de uitkomst staat ernaast.
 */
export function SyncButton({ variant = "button" }: { variant?: "icon" | "button" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null);

  // De melding bij het icoon verdwijnt vanzelf.
  useEffect(() => {
    if (!msg || variant !== "icon") return;
    const t = setTimeout(() => setMsg(null), 4000);
    return () => clearTimeout(t);
  }, [msg, variant]);

  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await syncGarminNow(createClient());
      const err = r.results.find((x) => x.error)?.error;
      const added = r.results.reduce((n, x) => n + (x.added ?? 0), 0);
      setMsg(
        err
          ? { text: `Fout: ${err}`, error: true }
          : { text: r.message ?? (added === 1 ? "1 nieuwe activiteit opgehaald" : `${added} nieuwe activiteiten opgehaald`), error: false },
      );
      router.refresh();
    } catch (e) {
      setMsg({ text: `Fout: ${e instanceof Error ? e.message : e}`, error: true });
    }
    setBusy(false);
  }

  const icon = <RefreshCw className={`size-5 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />;

  if (variant === "icon") {
    return (
      <>
        <button
          type="button"
          onClick={run}
          disabled={busy}
          className="btn btn-ghost btn-sm"
          aria-label={busy ? "Bezig met ophalen" : "Nu ophalen"}
          title="Nu ophalen"
        >
          {icon}
        </button>
        <div
          role="status"
          className={`pointer-events-none fixed inset-x-4 top-[calc(var(--nav-h)+0.5rem)] z-40 flex justify-center md:top-4 md:right-6 md:left-auto ${msg ? "" : "sr-only"}`}
        >
          {msg && (
            <span
              className={`rounded-full px-4 py-2 text-sm font-medium shadow-lg ${
                msg.error ? "bg-red-600 text-white" : "bg-zinc-900 text-white"
              }`}
            >
              {msg.text}
            </span>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={run} disabled={busy} className="btn btn-secondary btn-sm">
        <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
        {busy ? "Ophalen…" : "Nu ophalen"}
      </button>
      <span role="status" className={`text-sm ${msg?.error ? "text-red-700" : "text-zinc-600"}`}>
        {msg?.text}
      </span>
    </div>
  );
}

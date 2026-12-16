"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { syncGarminNow } from "@/lib/api";

export function SyncButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await syncGarminNow(createClient());
      const err = r.results.find((x) => x.error)?.error;
      const added = r.results.reduce((n, x) => n + (x.added ?? 0), 0);
      setMsg(err ? `Fout: ${err}` : r.message ?? `${added} nieuwe activiteit(en) opgehaald`);
      router.refresh();
    } catch (e) {
      setMsg(`Fout: ${e instanceof Error ? e.message : e}`);
    }
    setBusy(false);
  }

  return (
    <div className="flex items-center gap-3">
      <button
        onClick={run}
        disabled={busy}
        className="btn btn-secondary"
      >
        <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} />
        {busy ? "Ophalen…" : "Nu ophalen"}
      </button>
      {msg && <span className="text-sm text-zinc-600">{msg}</span>}
    </div>
  );
}

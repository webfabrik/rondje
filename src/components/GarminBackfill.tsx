"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { History } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { requestGarminBackfill, runGarminBackfillNow } from "@/lib/api";
import type { BackfillInfo } from "@/lib/backfill";

/**
 * Knop "Volledige geschiedenis importeren". Zonder userId voor jezelf (draait de eerste batch meteen);
 * met userId start een admin het voor een ander (de eerste batch volgt binnen 10 minuten).
 */
export function GarminBackfillButton({ info, userId, small = false }: { info: BackfillInfo; userId?: string; small?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const running = info.status === "running";

  async function start() {
    setBusy(true);
    setMsg(null);
    try {
      const db = createClient();
      await requestGarminBackfill(db, userId);
      if (!userId) {
        const r = await runGarminBackfillNow(db);
        const err = r.results.find((x) => x.error)?.error;
        if (err) setMsg(err);
      } else {
        setMsg("Gestart; de eerste batch volgt binnen 10 minuten.");
      }
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <button onClick={start} disabled={busy || running} className={`btn btn-secondary ${small ? "btn-sm" : ""}`}>
        <History className={`size-4 ${busy ? "animate-spin" : ""}`} />
        {running ? "Bezig met importeren…" : info.status === "done" ? "Opnieuw controleren" : "Volledige geschiedenis importeren"}
      </button>
      {msg && <span className="text-xs text-zinc-600">{msg}</span>}
    </div>
  );
}

"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { History } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { requestGarminBackfill, runGarminBackfillNow, type BackfillStatus } from "@/lib/api";
import { monthYear } from "@/lib/format";

export interface BackfillInfo {
  status: BackfillStatus;
  before: string | null;
  count: number;
}

/** Tekst over de voortgang van "volledige geschiedenis importeren". */
export function backfillText(b: BackfillInfo): string {
  const n = `${b.count} ${b.count === 1 ? "activiteit" : "activiteiten"}`;
  switch (b.status) {
    case "running":
      return `Bezig: ${n} toegevoegd${b.before ? `, nu bij ${monthYear(b.before)}` : ""}. Gaat vanzelf verder, ongeveer 15 per 10 minuten.`;
    case "done":
      return `Klaar: ${n} toegevoegd. Alles wat Garmin heeft staat nu in Rondje.`;
    case "paused":
      return `Gestopt na ${n}, omdat Garmin je sleutel niet accepteerde. Plak een nieuwe sleutel en start opnieuw.`;
    default:
      return "Eerst worden alleen de laatste 90 dagen opgehaald. Hiermee haal je ook alles daarvoor binnen.";
  }
}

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

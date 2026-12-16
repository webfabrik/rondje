"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { deleteConnection, saveProviderKey, syncGarminNow } from "@/lib/api";

export function GarminKeyForm({ connectionId }: { connectionId: string | null }) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const db = createClient();
    try {
      await saveProviderKey(db, "garmin", key);
      setKey("");
      setMsg("Sleutel opgeslagen. Eerste activiteiten worden nu opgehaald…");
      const r = await syncGarminNow(db);
      const err = r.results.find((x) => x.error)?.error;
      const added = r.results.reduce((n, x) => n + (x.added ?? 0), 0);
      setMsg(err ? `Sleutel opgeslagen, maar ophalen mislukte: ${err}` : `Gelukt: ${added} activiteit(en) opgehaald. De rest volgt automatisch.`);
      router.refresh();
    } catch (e) {
      setMsg(`Fout: ${e instanceof Error ? e.message : e}`);
    }
    setBusy(false);
  }

  async function remove() {
    if (!connectionId) return;
    setBusy(true);
    try {
      await deleteConnection(createClient(), connectionId);
      setMsg("Koppeling verwijderd (opgehaalde activiteiten blijven staan).");
      router.refresh();
    } catch (e) {
      setMsg(`Fout: ${e instanceof Error ? e.message : e}`);
    }
    setBusy(false);
  }

  return (
    <div className="mt-4">
      <form onSubmit={save} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="password"
          required
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={connectionId ? "Nieuwe sleutel plakken om te vervangen" : "Garmin API-sleutel plakken"}
          className="input flex-1 font-mono"
          autoComplete="off"
        />
        <button disabled={busy} className="btn btn-primary">
          {busy ? "Bezig…" : "Opslaan"}
        </button>
      </form>
      {connectionId && (
        <button onClick={remove} disabled={busy} className="btn btn-danger btn-sm mt-3">
          Koppeling verwijderen
        </button>
      )}
      {msg && <p className="mt-3 text-sm text-zinc-700">{msg}</p>}
    </div>
  );
}

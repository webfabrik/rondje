"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { createRouteFromActivity } from "@/lib/api";

export function SaveRouteButton({
  activityId,
  defaultName,
  existing,
}: {
  activityId: string;
  defaultName: string;
  existing: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(defaultName);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const id = await createRouteFromActivity(createClient(), activityId, name);
      router.push(`/routes/${id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {existing.length > 0 && (
        <span className="text-zinc-600">
          Opgeslagen als{" "}
          {existing.map((r, i) => (
            <span key={r.id}>
              {i > 0 && ", "}
              <Link href={`/routes/${r.id}`} className="font-medium text-brand-700 underline">
                {r.name}
              </Link>
            </span>
          ))}
        </span>
      )}
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="btn btn-secondary"
        >
          Opslaan als route
        </button>
      ) : (
        <form onSubmit={save} className="flex flex-wrap items-center gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="input w-56 py-2"
            aria-label="Naam van de route"
          />
          <button disabled={busy} className="btn btn-primary">
            {busy ? "Opslaan…" : "Opslaan"}
          </button>
          <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost">
            Annuleren
          </button>
        </form>
      )}
      {err && <span className="text-red-700">{err}</span>}
    </div>
  );
}

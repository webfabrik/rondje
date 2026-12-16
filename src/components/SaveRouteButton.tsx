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
              <Link href={`/routes/${r.id}`} className="text-orange-700 underline">
                {r.name}
              </Link>
            </span>
          ))}
        </span>
      )}
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="rounded-md bg-orange-600 px-3 py-1.5 font-medium text-white hover:bg-orange-700"
        >
          Opslaan als route
        </button>
      ) : (
        <form onSubmit={save} className="flex flex-wrap items-center gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="rounded-md border border-zinc-300 px-2 py-1.5"
            aria-label="Naam van de route"
          />
          <button disabled={busy} className="rounded-md bg-orange-600 px-3 py-1.5 font-medium text-white disabled:opacity-50">
            {busy ? "Opslaan…" : "Opslaan"}
          </button>
          <button type="button" onClick={() => setOpen(false)} className="text-zinc-500 underline">
            Annuleren
          </button>
        </form>
      )}
      {err && <span className="text-red-700">{err}</span>}
    </div>
  );
}

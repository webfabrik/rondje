"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Link2Off } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { updateMyProfile, type Profile } from "@/lib/profile-api";
import { SHARE_FIELDS, shareFieldSet, shareFieldsToStore, type ShareField } from "@/lib/share";
import { deleteShare, type MyShare } from "@/lib/share-api";

/** Instellingen › Delen: wat een deellink laat zien. */
export function ShareSettingsForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [mode, setMode] = useState<"all" | "custom">(profile.share_fields == null ? "all" : "custom");
  const [selected, setSelected] = useState<Set<ShareField>>(() => shareFieldSet(profile.share_fields));
  const [hideEnds, setHideEnds] = useState(profile.share_hide_ends);
  const [state, setState] = useState<"idle" | "busy" | "ok" | string>("idle");

  function toggle(key: ShareField, on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    try {
      await updateMyProfile(createClient(), profile.id, {
        share_fields: mode === "all" ? null : shareFieldsToStore(selected),
        share_hide_ends: hideEnds,
      });
      setState("ok");
      router.refresh();
      setTimeout(() => setState("idle"), 2000);
    } catch (err) {
      setState(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <div className="inline-flex self-start rounded-xl bg-zinc-100 p-1" role="radiogroup" aria-label="Wat deel je">
        {(
          [
            ["all", "Alles delen"],
            ["custom", "Eigen selectie"],
          ] as const
        ).map(([v, l]) => (
          <button
            type="button"
            role="radio"
            aria-checked={mode === v}
            key={v}
            onClick={() => setMode(v)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              mode === v ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-800"
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      {mode === "custom" && (
        <fieldset className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
          <legend className="mb-2 text-sm text-zinc-600">Afstand, tijd, titel en datum deel je altijd. Kies wat er nog meer bij mag:</legend>
          {SHARE_FIELDS.map((f) => (
            <label key={f.key} className="flex items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={selected.has(f.key)}
                onChange={(e) => toggle(f.key, e.target.checked)}
                className="mt-0.5 size-4 accent-brand-600"
              />
              <span>
                {f.label}
                {f.hint && <span className="block text-xs text-zinc-500">{f.hint}</span>}
              </span>
            </label>
          ))}
        </fieldset>
      )}

      <label className="flex items-start gap-2.5 rounded-xl border border-zinc-200/70 bg-zinc-50/60 p-3 text-sm">
        <input type="checkbox" checked={hideEnds} onChange={(e) => setHideEnds(e.target.checked)} className="mt-0.5 size-4 accent-brand-600" />
        <span>
          <span className="font-medium">Start en finish verbergen</span>
          <span className="block text-xs text-zinc-500">
            Laat de eerste en laatste 200 m van de route weg op de kaart, zodat je huisadres niet te zien is.
          </span>
        </span>
      </label>

      <div className="flex items-center gap-3">
        <button disabled={state === "busy"} className="btn btn-primary">
          {state === "busy" ? "Opslaan…" : "Opslaan"}
        </button>
        {state === "ok" && (
          <span className="flex items-center gap-1 text-sm text-emerald-700">
            <Check className="size-4" /> Opgeslagen
          </span>
        )}
        {!["idle", "busy", "ok"].includes(state) && <span className="text-sm text-red-700">{state}</span>}
      </div>
      <p className="text-xs text-zinc-500">Geldt meteen voor al je deellinks, ook die je eerder hebt gedeeld.</p>
    </form>
  );
}

/** Lijst van gedeelde activiteiten met een knop om de link in te trekken. */
export function MySharesList({ shares }: { shares: MyShare[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  if (!shares.length) {
    return <p className="text-sm text-zinc-500">Je hebt nog niets gedeeld. Gebruik de knop Delen op een activiteit.</p>;
  }
  return (
    <ul className="divide-y divide-zinc-100">
      {shares.map((s) => (
        <li key={s.token} className="flex items-center justify-between gap-3 py-2.5">
          <div className="min-w-0">
            <Link href={`/deel/${s.token}`} className="block truncate text-sm font-medium hover:text-brand-700">
              {s.activity?.name ?? "Activiteit"}
            </Link>
            <span className="text-xs text-zinc-500">
              {s.activity
                ? new Date(s.activity.start_time).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Amsterdam" })
                : ""}
            </span>
          </div>
          <button
            disabled={busy === s.token}
            onClick={async () => {
              setBusy(s.token);
              try {
                await deleteShare(createClient(), s.token);
                router.refresh();
              } finally {
                setBusy(null);
              }
            }}
            className="btn btn-ghost btn-sm shrink-0 text-red-700"
          >
            <Link2Off className="size-4" /> Intrekken
          </button>
        </li>
      ))}
    </ul>
  );
}

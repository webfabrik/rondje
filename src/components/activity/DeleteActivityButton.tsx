"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { deleteActivity } from "@/lib/api";

/** Verwijdert een activiteit voorgoed (na bevestigen); de sync importeert hem daarna nooit opnieuw. */
export function DeleteActivityButton({ activityId, title }: { activityId: string; title: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy]);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await deleteActivity(createClient(), activityId);
      router.replace("/");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verwijderen lukte niet.");
      setBusy(false);
    }
  }

  const close = () => !busy && setOpen(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn btn-ghost btn-sm text-red-700">
        <Trash2 className="size-4" aria-hidden="true" /> Activiteit verwijderen
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-900/40 p-0 sm:items-center sm:p-4" onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="verwijder-titel"
            className="w-full rounded-t-2xl bg-white p-5 shadow-xl sm:max-w-md sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 id="verwijder-titel" className="section-title">Activiteit verwijderen</h2>
              <button onClick={close} className="btn btn-ghost btn-sm" aria-label="Sluiten">
                <X className="size-4" />
              </button>
            </div>
            <p className="text-sm text-zinc-600">
              <strong className="font-semibold text-zinc-900">{title}</strong> verdwijnt voorgoed uit Rondje, met de
              kaart, grafieken, records en een eventuele deellink. De sync haalt hem ook nooit meer opnieuw op. Dit kun
              je niet ongedaan maken.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" onClick={close} disabled={busy} className="btn btn-secondary">
                Annuleren
              </button>
              <button type="button" onClick={remove} disabled={busy} className="btn btn-danger">
                <Trash2 className="size-4" aria-hidden="true" /> {busy ? "Bezig…" : "Verwijderen"}
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-3 text-sm text-red-700">
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

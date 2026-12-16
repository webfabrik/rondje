"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { deleteRoute, renameRoute } from "@/lib/api";
import { gpxFileName, toGpx } from "@/lib/gpx";

export function RouteActions({
  id,
  name,
  coords,
  elevations,
}: {
  id: string;
  name: string;
  coords: [number, number][];
  elevations: (number | null)[] | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  function downloadGpx() {
    const blob = new Blob([toGpx({ name, coords, elevations })], { type: "application/gpx+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = gpxFileName(name);
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function rename() {
    const n = window.prompt("Nieuwe naam", name);
    if (!n || n === name) return;
    setBusy(true);
    await renameRoute(createClient(), id, n);
    router.refresh();
    setBusy(false);
  }

  async function remove() {
    if (!window.confirm(`Route "${name}" verwijderen?`)) return;
    setBusy(true);
    await deleteRoute(createClient(), id);
    router.push("/routes");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap gap-2 text-sm">
      <Link href={`/routes/${id}/bewerken`} className="rounded-md bg-orange-600 px-3 py-1.5 font-medium text-white hover:bg-orange-700">
        Route bewerken
      </Link>
      <button onClick={downloadGpx} className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 hover:bg-zinc-100">
        GPX downloaden
      </button>
      <button onClick={rename} disabled={busy} className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 hover:bg-zinc-100">
        Naam wijzigen
      </button>
      <button onClick={remove} disabled={busy} className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-red-700 hover:bg-red-50">
        Verwijderen
      </button>
    </div>
  );
}

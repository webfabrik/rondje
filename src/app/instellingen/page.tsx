import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getConnections } from "@/lib/api";
import { GarminKeyForm } from "@/components/GarminKeyForm";
import { dateTime } from "@/lib/format";

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Koppelingen</h1>
      <Suspense fallback={<p className="text-zinc-500">Laden…</p>}>
        <Garmin />
      </Suspense>
      <p className="text-sm text-zinc-500">Later komen hier meer bronnen bij (Wahoo, Polar, Coros, …).</p>
    </div>
  );
}

async function Garmin() {
  const db = await createClient();
  const garmin = (await getConnections(db)).find((c) => c.provider_id === "garmin");
  return (
    <section className="rounded-lg border border-zinc-200 bg-white p-5">
      <h2 className="text-lg font-medium">Garmin Connect</h2>
      {garmin ? (
        <p className="mt-1 text-sm text-zinc-600">
          Gekoppeld sinds {dateTime(garmin.created_at)}.{" "}
          {garmin.status === "error" ? (
            <span className="text-red-700">Probleem: {garmin.last_error}</span>
          ) : garmin.last_synced_at ? (
            <>Laatst opgehaald: {dateTime(garmin.last_synced_at)}.</>
          ) : (
            <>Wordt binnen het uur voor het eerst opgehaald.</>
          )}
        </p>
      ) : (
        <p className="mt-1 text-sm text-zinc-600">Nog niet gekoppeld.</p>
      )}
      <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-zinc-700">
        <li>
          Open{" "}
          <a
            className="text-orange-700 underline"
            href="https://connect.garmin.com/app/settings/personalApiToken"
            target="_blank"
            rel="noreferrer"
          >
            Garmin Connect → Instellingen → Personal API
          </a>
          .
        </li>
        <li>Klik op Create, kies als geldigheid 1 jaar en kopieer de sleutel (je ziet hem maar één keer).</li>
        <li>Plak hem hieronder. Hij wordt versleuteld opgeslagen en is daarna niet meer zichtbaar.</li>
      </ol>
      <GarminKeyForm connectionId={garmin?.id ?? null} />
    </section>
  );
}

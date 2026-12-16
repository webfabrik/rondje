import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Activity, AlertTriangle, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { adminGarminBackfill, adminListUsers, displayName, getMyProfile } from "@/lib/profile-api";
import { dateTime, monthYear, relativeDay } from "@/lib/format";
import { GarminBackfillButton } from "@/components/GarminBackfill";
import { backfillText } from "@/lib/backfill";
import { InviteForm, UserActions } from "@/components/admin/AdminControls";
import { Loading, PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Beheer" };

export default function AdminPage() {
  return (
    <div className="flex flex-col">
      <PageHeader title="Beheer" subtitle="Gebruikers, uitnodigingen en koppelingen" />
      <Suspense fallback={<Loading />}>
        <Admin />
      </Suspense>
    </div>
  );
}

async function Admin() {
  const db = await createClient();
  const me = await getMyProfile(db);
  if (me?.role !== "admin") redirect("/");
  const [users, backfills] = await Promise.all([adminListUsers(db), adminGarminBackfill(db)]);
  const backfillOf = new Map(backfills.map((b) => [b.user_id, b]));
  const activities = users.reduce((n, u) => n + Number(u.activity_count), 0);
  const problems = users.filter((u) => u.garmin_status === "error" || u.garmin_last_error).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-3">
        <Tile icon={<Users className="size-[18px]" />} label="Gebruikers" value={users.length} />
        <Tile icon={<Activity className="size-[18px]" />} label="Activiteiten" value={activities} />
        <Tile icon={<AlertTriangle className="size-[18px]" />} label="Sync-problemen" value={problems} warn={problems > 0} />
      </div>

      <section className="card p-5 md:p-6">
        <h2 className="section-title">Iemand uitnodigen</h2>
        <p className="mt-0.5 text-sm text-zinc-500">
          Rondje is alleen op uitnodiging. Je krijgt een persoonlijke link die je zelf deelt (mail, WhatsApp). De link werkt één keer.
        </p>
        <div className="mt-5">
          <InviteForm />
        </div>
      </section>

      <section className="card overflow-hidden">
        <h2 className="section-title px-5 pt-5 md:px-6">Gebruikers</h2>
        <ul className="mt-3 divide-y divide-zinc-100">
          {users.map((u) => {
            const pending = !u.last_sign_in_at;
            const blocked = u.banned_until != null && new Date(u.banned_until) > new Date();
            return (
              <li key={u.id} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:flex-wrap md:items-center md:px-6">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-zinc-100 font-semibold text-zinc-600 uppercase">
                    {displayName(u).slice(0, 1)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-semibold">{displayName(u)}</span>
                      {u.role === "admin" && <span className="chip bg-brand-50 text-brand-700">Admin</span>}
                      {pending && <span className="chip bg-amber-50 text-amber-700">Uitgenodigd</span>}
                      {blocked && <span className="chip bg-red-50 text-red-700">Geblokkeerd</span>}
                      {u.id === me.id && <span className="chip">Jij</span>}
                    </div>
                    <div className="truncate text-xs text-zinc-500">{u.email}</div>
                    <div className="mt-1 text-xs text-zinc-500">
                      {u.activity_count} activiteiten
                      {u.last_activity_at && ` · laatste ${relativeDay(u.last_activity_at).toLowerCase()}`}
                      {" · "}
                      {u.garmin_status ? (
                        u.garmin_last_error ? (
                          <span className="text-red-700">Garmin: {u.garmin_last_error}</span>
                        ) : (
                          <>Garmin {u.garmin_last_synced_at ? `opgehaald ${dateTime(u.garmin_last_synced_at)}` : "gekoppeld"}</>
                        )
                      ) : (
                        "geen Garmin"
                      )}
                      {u.last_sign_in_at && ` · ingelogd ${relativeDay(u.last_sign_in_at).toLowerCase()}`}
                    </div>
                    {u.garmin_status && backfillOf.get(u.id) && (
                      <BackfillRow b={backfillOf.get(u.id)!} userId={u.id} />
                    )}
                  </div>
                </div>
                {u.id !== me.id && <UserActions user={{ id: u.id, name: displayName(u), role: u.role, blocked, pending }} />}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Tile({ icon, label, value, warn = false }: { icon: React.ReactNode; label: string; value: number; warn?: boolean }) {
  return (
    <div className="card flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-3">
      <span className={`grid size-9 place-items-center rounded-xl ${warn ? "bg-red-50 text-red-600" : "bg-zinc-100 text-zinc-500"}`}>{icon}</span>
      <div>
        <div className="text-xl leading-tight font-bold tabular-nums">{value.toLocaleString("nl-NL")}</div>
        <div className="text-xs text-zinc-500">{label}</div>
      </div>
    </div>
  );
}

/** Volledige geschiedenis per gebruiker: tot wanneer staat het erin, en knop om te importeren. */
function BackfillRow({ b, userId }: { b: NonNullable<Awaited<ReturnType<typeof adminGarminBackfill>>[number]>; userId: string }) {
  const info = { status: b.backfill_status, before: b.backfill_before, count: b.backfill_count };
  return (
    <div className="mt-2 flex flex-col gap-2 text-xs text-zinc-500 sm:flex-row sm:items-center">
      <span className="min-w-0 flex-1">
        {b.first_activity_at ? `Activiteiten vanaf ${monthYear(b.first_activity_at)}. ` : ""}
        {b.backfill_status === "idle" ? "Volledige geschiedenis nog niet geïmporteerd." : backfillText(info)}
      </span>
      <GarminBackfillButton info={info} userId={userId} small />
    </div>
  );
}

import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { displayName, getMyProfile } from "@/lib/profile-api";
import { NavList, NavListStatic } from "./NavList";
import { SignOutButton } from "./SignOutButton";

/** Onderkant van de zijbalk: instellingen, beheer (alleen admins) en de ingelogde gebruiker. */
export function AccountNav() {
  return (
    <Suspense fallback={<NavListStatic set="account" variant="sidebar" />}>
      <Account />
    </Suspense>
  );
}

async function Account() {
  const profile = await getMyProfile(await createClient()).catch(() => null);
  const set = profile?.role === "admin" ? "account-admin" : "account";
  const name = displayName(profile);
  return (
    <>
      <Suspense fallback={<NavListStatic set={set} variant="sidebar" />}>
        <NavList set={set} variant="sidebar" />
      </Suspense>
      {profile && (
        <div className="mt-3 flex items-center gap-3 border-t border-zinc-200/70 px-1 pt-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-zinc-900 text-sm font-semibold text-white uppercase">
            {name.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{name}</div>
            <div className="truncate text-xs text-zinc-500">{profile.role === "admin" ? "Admin" : profile.email}</div>
          </div>
          <SignOutButton compact />
        </div>
      )}
    </>
  );
}

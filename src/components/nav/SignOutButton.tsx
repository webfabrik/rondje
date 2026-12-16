"use client";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton({ compact = false }: { compact?: boolean }) {
  async function signOut() {
    await createClient().auth.signOut();
    // Volledige paginalading: wist ook de verborgen, bewaarde pagina's (React Activity) met je data.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- bewust een volledige lading
    window.location.href = "/login";
  }
  return (
    <button onClick={signOut} className={compact ? "btn btn-ghost btn-sm px-2" : "btn btn-secondary w-full"} title="Uitloggen">
      <LogOut className="size-4" />
      {!compact && "Uitloggen"}
    </button>
  );
}

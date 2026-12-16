"use client";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }
  return (
    <button onClick={signOut} className={compact ? "btn btn-ghost btn-sm px-2" : "btn btn-secondary w-full"} title="Uitloggen">
      <LogOut className="size-4" />
      {!compact && "Uitloggen"}
    </button>
  );
}

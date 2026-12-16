"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { deletePlan } from "@/lib/training-api";

export function DeletePlanButton({ planId }: { planId: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  if (!confirm)
    return (
      <button onClick={() => setConfirm(true)} className="text-sm text-red-700 underline">
        Plan verwijderen
      </button>
    );
  return (
    <span className="flex gap-3 text-sm">
      Zeker weten?
      <button
        className="font-medium text-red-700 underline"
        onClick={async () => {
          await deletePlan(createClient(), planId);
          router.push("/trainingsplan");
          router.refresh();
        }}
      >
        Ja, verwijderen
      </button>
      <button className="underline" onClick={() => setConfirm(false)}>
        Nee
      </button>
    </span>
  );
}

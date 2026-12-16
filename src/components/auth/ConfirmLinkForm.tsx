"use client";
import { useActionState } from "react";
import Link from "next/link";
import { redeemLink, type ConfirmState } from "@/app/(kaal)/auth/confirm/actions";
import { linkCopy } from "@/lib/auth-links";

/** Knop die een eenmalige link pas bij een klik (POST) verzilvert. */
export function ConfirmLinkForm({ tokenHash, type, next }: { tokenHash: string; type: string; next: string }) {
  const [state, action, pending] = useActionState<ConfirmState, FormData>(redeemLink, { error: null });
  const copy = linkCopy(type);
  return (
    <div className="card p-6">
      <h1 className="text-lg font-bold tracking-tight">{copy.title}</h1>
      <p className="mt-1 mb-5 text-sm text-zinc-500">{copy.text}</p>
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="token_hash" value={tokenHash} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="next" value={next} />
        <button disabled={pending} className="btn btn-primary py-2.5">
          {pending ? "Bezig…" : copy.button}
        </button>
      </form>
      {state.error && (
        <div className="mt-4 flex flex-col gap-2">
          <p className="text-sm text-red-700" role="alert">
            {state.error}
          </p>
          <Link href="/login" className="text-sm font-medium text-brand-700 hover:underline">
            Naar inloggen
          </Link>
        </div>
      )}
    </div>
  );
}

"use client";
import { useActionState, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { login, type LoginState } from "@/app/(kaal)/login/actions";

/** Inlogformulier (Server Action) met een wisselknop naar "wachtwoord vergeten". */
export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { error: null });
  const [email, setEmail] = useState("");
  const [resetMsg, setResetMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    setResetBusy(true);
    setResetMsg(null);
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/welkom`,
    });
    setResetMsg(
      error
        ? { ok: false, text: "Versturen mislukt: " + error.message }
        : { ok: true, text: "Als dit adres een account heeft, staat er nu een link in je mailbox." },
    );
    setResetBusy(false);
  }

  const emailInput = (
    <div>
      <label className="label" htmlFor="email">E-mailadres</label>
      <input
        id="email"
        name="email"
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="input"
        autoComplete="email"
      />
    </div>
  );

  return (
    <div className="card p-6">
      <h1 className="mb-4 text-lg font-bold tracking-tight">{mode === "login" ? "Inloggen" : "Wachtwoord vergeten"}</h1>
      {linkError && mode === "login" && !state.error && (
        <p className="mb-3 text-sm text-red-700">Die link is verlopen of al gebruikt. Log in of vraag een nieuwe link aan.</p>
      )}
      {mode === "login" ? (
        <form action={action} className="flex flex-col gap-3">
          <input type="hidden" name="next" value={next} />
          {emailInput}
          <div>
            <label className="label" htmlFor="password">Wachtwoord</label>
            <input id="password" name="password" type="password" required className="input" autoComplete="current-password" />
          </div>
          <button disabled={pending} className="btn btn-primary mt-1 py-2.5">
            {pending ? "Bezig…" : "Inloggen"}
          </button>
          {state.error && <p className="text-sm text-red-700">{state.error}</p>}
        </form>
      ) : (
        <form onSubmit={reset} className="flex flex-col gap-3">
          {emailInput}
          <button disabled={resetBusy} className="btn btn-primary mt-1 py-2.5">
            {resetBusy ? "Bezig…" : "Stuur resetlink"}
          </button>
          {resetMsg && <p className={`text-sm ${resetMsg.ok ? "text-emerald-700" : "text-red-700"}`}>{resetMsg.text}</p>}
        </form>
      )}
      <button
        type="button"
        onClick={() => {
          setMode(mode === "login" ? "reset" : "login");
          setResetMsg(null);
        }}
        className="mt-4 text-sm font-medium text-brand-700 hover:underline"
      >
        {mode === "login" ? "Wachtwoord vergeten?" : "Terug naar inloggen"}
      </button>
    </div>
  );
}

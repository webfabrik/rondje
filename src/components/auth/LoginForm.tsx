"use client";
import { useActionState, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { login, loginWithGoogle, type LoginState } from "@/app/(kaal)/login/actions";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { resetErrorText } from "@/lib/auth-errors";

/** Inlogformulier (Server Actions): Google als dat aanstaat, wachtwoord, en een wisselknop naar "wachtwoord vergeten". */
export function LoginForm({ next, notice, google }: { next: string; notice: string | null; google: boolean }) {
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
        ? { ok: false, text: resetErrorText(error) }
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
      {notice && mode === "login" && !state.error && (
        <p className="mb-3 text-sm text-red-700" role="alert">{notice}</p>
      )}
      {google && mode === "login" && (
        <>
          <form action={loginWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <GoogleButton />
          </form>
          <div className="my-4 flex items-center gap-3 text-xs text-zinc-500">
            <span className="h-px flex-1 bg-zinc-200" />
            of met je wachtwoord
            <span className="h-px flex-1 bg-zinc-200" />
          </div>
        </>
      )}
      {mode === "login" ? (
        <form action={action} className="flex flex-col gap-3">
          <input type="hidden" name="next" value={next} />
          {emailInput}
          <div>
            <label className="label" htmlFor="password">Wachtwoord</label>
            <PasswordInput id="password" name="password" required autoComplete="current-password" />
          </div>
          <button disabled={pending} className="btn btn-primary mt-1 py-2.5">
            {pending ? "Bezig…" : "Inloggen"}
          </button>
          {state.error && <p className="text-sm text-red-700" role="alert">{state.error}</p>}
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

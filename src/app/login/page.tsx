"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { APP_TAGLINE } from "@/config";
import { Logo } from "@/components/nav/Logo";

/** Inloggen. Nieuwe accounts komen er alleen via een uitnodiging van een admin. */
export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const supabase = createClient();
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg({ ok: false, text: "Inloggen mislukt. Controleer je e-mailadres en wachtwoord." });
      else {
        router.replace("/");
        router.refresh();
      }
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/welkom`,
      });
      setMsg(
        error
          ? { ok: false, text: "Versturen mislukt: " + error.message }
          : { ok: true, text: "Als dit adres een account heeft, staat er nu een link in je mailbox." },
      );
    }
    setBusy(false);
  }

  return (
    <div className="rondje-bare flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,var(--color-brand-100),transparent_60%)] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <Logo size="lg" />
          <p className="text-sm text-zinc-500">{APP_TAGLINE}</p>
        </div>
        <div className="card p-6">
          <h1 className="mb-4 text-lg font-bold tracking-tight">{mode === "login" ? "Inloggen" : "Wachtwoord vergeten"}</h1>
          <form onSubmit={submit} className="flex flex-col gap-3">
            <div>
              <label className="label" htmlFor="email">E-mailadres</label>
              <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input" autoComplete="email" />
            </div>
            {mode === "login" && (
              <div>
                <label className="label" htmlFor="password">Wachtwoord</label>
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input"
                  autoComplete="current-password"
                />
              </div>
            )}
            <button disabled={busy} className="btn btn-primary mt-1 py-2.5">
              {busy ? "Bezig…" : mode === "login" ? "Inloggen" : "Stuur resetlink"}
            </button>
          </form>
          {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>{msg.text}</p>}
          <button
            onClick={() => {
              setMode(mode === "login" ? "reset" : "login");
              setMsg(null);
            }}
            className="mt-4 text-sm font-medium text-brand-700 hover:underline"
          >
            {mode === "login" ? "Wachtwoord vergeten?" : "Terug naar inloggen"}
          </button>
        </div>
        <p className="mt-6 text-center text-xs text-zinc-500">
          Rondje is alleen op uitnodiging. Vraag de beheerder om een uitnodiging.
        </p>
      </div>
    </div>
  );
}

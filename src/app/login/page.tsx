"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { APP_NAME, APP_TAGLINE } from "@/config";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const supabase = createClient();
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg("Inloggen mislukt: " + error.message);
      else {
        router.replace("/");
        router.refresh();
      }
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) setMsg("Registreren mislukt: " + error.message);
      else if (data.session) {
        router.replace("/");
        router.refresh();
      } else setMsg("Check je mail en klik op de bevestigingslink. Daarna kun je inloggen.");
    }
    setBusy(false);
  }

  return (
    <div className="mx-auto mt-10 max-w-sm rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-semibold">{APP_NAME}</h1>
      <p className="mb-6 text-sm text-zinc-500">{APP_TAGLINE}</p>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <input
          type="email"
          required
          placeholder="E-mailadres"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-md border border-zinc-300 px-3 py-2"
          autoComplete="email"
        />
        <input
          type="password"
          required
          minLength={8}
          placeholder="Wachtwoord (min. 8 tekens)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-md border border-zinc-300 px-3 py-2"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
        />
        <button disabled={busy} className="rounded-md bg-orange-600 px-3 py-2 font-medium text-white disabled:opacity-50">
          {mode === "login" ? "Inloggen" : "Account maken"}
        </button>
      </form>
      {msg && <p className="mt-3 text-sm text-zinc-700">{msg}</p>}
      <button
        onClick={() => setMode(mode === "login" ? "signup" : "login")}
        className="mt-4 text-sm text-orange-700 underline"
      >
        {mode === "login" ? "Nog geen account? Registreer" : "Heb je al een account? Log in"}
      </button>
    </div>
  );
}

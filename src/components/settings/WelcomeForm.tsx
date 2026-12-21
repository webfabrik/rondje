"use client";
import { useEffect, useState } from "react";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { createClient } from "@/lib/supabase/client";
import { getMyProfile, updateMyProfile } from "@/lib/profile-api";

export function WelcomeForm() {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);

  useEffect(() => {
    getMyProfile(createClient())
      .then((p) => {
        if (!p) return;
        setProfileId(p.id);
        setName((n) => n || p.display_name || "");
      })
      .catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const db = createClient();
    const { error } = await db.auth.updateUser({ password });
    if (error) {
      setMsg("Wachtwoord opslaan mislukt: " + error.message);
      setBusy(false);
      return;
    }
    if (profileId && name.trim()) await updateMyProfile(db, profileId, { display_name: name.trim() }).catch(() => {});
    // Volledige paginalading, zodat de app-schil met menu meteen met je nieuwe profiel laadt.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- bewust een volledige lading
    window.location.href = "/";
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div>
        <label className="label" htmlFor="name">Naam</label>
        <input id="name" value={name} onChange={(e) => setName(e.target.value)} className="input" autoComplete="name" placeholder="Hoe heet je?" />
      </div>
      <div>
        <label className="label" htmlFor="pw">Wachtwoord</label>
        <PasswordInput
          id="pw"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          placeholder="Minimaal 8 tekens"
        />
      </div>
      <button disabled={busy} className="btn btn-primary mt-1 py-2.5">
        {busy ? "Bezig…" : "Aan de slag"}
      </button>
      {msg && <p className="text-sm text-red-700">{msg}</p>}
    </form>
  );
}

"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Check, Copy, KeyRound, LockKeyhole, Mail, MessageCircle, Trash2, UserPlus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { adminAction, adminSetRole, type Role } from "@/lib/profile-api";
import { APP_NAME } from "@/config";

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Goed over te typen tijdelijk wachtwoord (geen 0/O, 1/l/I). */
function tempPassword(length = 12) {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-secondary"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      <span className="hidden sm:inline">{copied ? "Gekopieerd" : "Kopiëren"}</span>
    </button>
  );
}

/** Link tonen met kopiëren, mailen en WhatsApp. */
function ShareLink({ link, email, kind, onClose }: { link: string; email?: string; kind: "invite" | "login"; onClose?: () => void }) {
  const text =
    kind === "invite"
      ? `Je bent uitgenodigd voor ${APP_NAME}! Open deze link en druk op "Account activeren": ${link}`
      : `Hier is je link om in te loggen bij ${APP_NAME} en een nieuw wachtwoord te kiezen: ${link}`;
  return (
    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-emerald-900">
          {kind === "invite" ? "Uitnodiging klaar." : "Inloglink klaar."} Deel deze link; hij werkt één keer.
        </p>
        {onClose && (
          <button type="button" onClick={onClose} className="btn btn-ghost btn-sm -mt-1 -mr-1 px-1.5" aria-label="Sluiten">
            <X className="size-4" />
          </button>
        )}
      </div>
      <p className="mb-2 text-xs text-emerald-800">
        De link opent eerst een pagina met een knop, dus een voorbeeldje in WhatsApp maakt hem niet ongeldig. Hij is
        beperkt geldig (standaard 1 uur). Lukt het niet, stel dan een tijdelijk wachtwoord in.
      </p>
      <div className="flex gap-2">
        <input readOnly value={link} className="input min-w-0 font-mono text-xs" onFocus={(e) => e.target.select()} />
        <CopyButton value={link} />
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <a
          className="btn btn-ghost btn-sm"
          href={`mailto:${email ?? ""}?subject=${encodeURIComponent(`Uitnodiging voor ${APP_NAME}`)}&body=${encodeURIComponent(text)}`}
        >
          <Mail className="size-3.5" /> Mailen
        </a>
        <a className="btn btn-ghost btn-sm" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
          <MessageCircle className="size-3.5" /> WhatsApp
        </a>
      </div>
    </div>
  );
}

export function InviteForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ link: string; email: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setResult(null);
    try {
      const r = await adminAction(createClient(), { action: "invite", email, role, redirectTo: window.location.origin });
      setResult({ link: r.link!, email });
      setEmail("");
      router.refresh();
    } catch (e) {
      setErr(errText(e));
    }
    setBusy(false);
  }

  return (
    <div>
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="email"
          required
          placeholder="naam@voorbeeld.nl"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="input flex-1"
          aria-label="E-mailadres"
        />
        <select value={role} onChange={(e) => setRole(e.target.value as Role)} className="input sm:w-36" aria-label="Rol">
          <option value="member">Lid</option>
          <option value="admin">Admin</option>
        </select>
        <button disabled={busy} className="btn btn-primary">
          <UserPlus className="size-4" /> {busy ? "Bezig…" : "Uitnodigen"}
        </button>
      </form>
      {err && <p className="mt-2 text-sm text-red-700">{err}</p>}
      {result && <ShareLink link={result.link} email={result.email} kind="invite" />}
    </div>
  );
}

export function UserActions({ user }: { user: { id: string; name: string; role: Role; blocked: boolean; pending: boolean } }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pw, setPw] = useState<string | null>(null);
  const [pwDone, setPwDone] = useState(false);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      router.refresh();
    } catch (e) {
      setErr(errText(e));
    }
    setBusy(false);
  }
  const db = () => createClient();

  return (
    // Op desktop "contents": knoppen staan rechts in de rij, meldingen en panelen eronder over de volle breedte.
    // Anders drukt een brede link-melding de naam en het e-mailadres weg.
    <div className="flex flex-col items-stretch gap-2 md:contents">
      <div className="flex flex-wrap items-center gap-1.5 md:ml-auto">
        <select
          disabled={busy}
          value={user.role}
          onChange={(e) => run(() => adminSetRole(db(), user.id, e.target.value as Role))}
          className="input w-auto py-1.5 text-xs"
          aria-label={`Rol van ${user.name}`}
        >
          <option value="member">Lid</option>
          <option value="admin">Admin</option>
        </select>
        <button
          disabled={busy}
          className="btn btn-secondary btn-sm"
          onClick={() =>
            run(async () => {
              const r = await adminAction(db(), { action: "login_link", userId: user.id, redirectTo: window.location.origin });
              setLink(r.link!);
            })
          }
          title={user.pending ? "Nieuwe uitnodigingslink" : "Link om een nieuw wachtwoord te kiezen"}
        >
          <KeyRound className="size-3.5" /> {user.pending ? "Nieuwe link" : "Inloglink"}
        </button>
        <button
          disabled={busy}
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setPw(pw === null ? tempPassword() : null);
            setPwDone(false);
          }}
          title="Tijdelijk wachtwoord instellen, zonder link"
        >
          <LockKeyhole className="size-3.5" /> Wachtwoord
        </button>
        <button
          disabled={busy}
          className="btn btn-secondary btn-sm"
          onClick={() => run(() => adminAction(db(), { action: "block", userId: user.id, blocked: !user.blocked }))}
        >
          <Ban className="size-3.5" /> {user.blocked ? "Deblokkeren" : "Blokkeren"}
        </button>
        {!confirmDelete ? (
          <button disabled={busy} className="btn btn-danger btn-sm" onClick={() => setConfirmDelete(true)} aria-label={`${user.name} verwijderen`}>
            <Trash2 className="size-3.5" />
          </button>
        ) : (
          <span className="flex items-center gap-1.5">
            <button
              disabled={busy}
              className="btn btn-sm bg-red-600 text-white hover:bg-red-700"
              onClick={() => run(() => adminAction(db(), { action: "delete", userId: user.id }))}
            >
              {user.pending ? "Uitnodiging intrekken" : "Definitief verwijderen"}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>
              Annuleren
            </button>
          </span>
        )}
      </div>
      {confirmDelete && !user.pending && (
        <p className="text-xs text-red-700 md:basis-full md:text-right">Alle activiteiten, routes en plannen van {user.name} worden ook verwijderd.</p>
      )}
      {err && <p className="text-xs text-red-700 md:basis-full md:text-right">{err}</p>}
      {link && (
        <div className="md:basis-full">
          <ShareLink link={link} kind={user.pending ? "invite" : "login"} onClose={() => setLink(null)} />
        </div>
      )}
      {pw !== null && (
        <form
          className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-3 md:basis-full"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await adminAction(db(), { action: "set_password", userId: user.id, password: pw });
              setPwDone(true);
            });
          }}
        >
          <label className="label" htmlFor={`pw-${user.id}`}>
            Tijdelijk wachtwoord voor {user.name}
          </label>
          <div className="flex gap-2">
            <input
              id={`pw-${user.id}`}
              value={pw}
              minLength={8}
              required
              onChange={(e) => {
                setPw(e.target.value);
                setPwDone(false);
              }}
              className="input font-mono text-sm"
              autoComplete="off"
            />
            {pwDone ? <CopyButton value={pw} /> : (
              <button disabled={busy} className="btn btn-primary">
                Instellen
              </button>
            )}
          </div>
          <p className={`mt-2 text-xs ${pwDone ? "text-emerald-800" : "text-zinc-500"}`}>
            {pwDone
              ? `Ingesteld. Geef het wachtwoord door; ${user.name} logt in met het e-mailadres en kan het daarna wijzigen bij Instellingen.`
              : "Werkt meteen en verloopt niet. Handig als een link niet aankomt of al gebruikt is."}
          </p>
        </form>
      )}
    </div>
  );
}

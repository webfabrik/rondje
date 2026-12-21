"use client";
import { useActionState, useState } from "react";
import {
  login,
  loginWithCode,
  requestLoginMail,
  type LoginState,
  type MailState,
} from "@/app/(kaal)/login/actions";
import { PasswordInput } from "@/components/ui/PasswordInput";

const NO_ERROR: LoginState = { error: null };

function ErrorText({ children }: { children: string | null }) {
  return children ? (
    <p className="text-sm text-red-700" role="alert">{children}</p>
  ) : null;
}

/** Inloggen: e-mailadres → mail met link en code. Een wachtwoord is optioneel, voor wie er een heeft. */
export function LoginForm({ next, linkError }: { next: string; linkError: boolean }) {
  const [mode, setMode] = useState<"mail" | "wachtwoord">("mail");
  const [email, setEmail] = useState("");
  const [mail, sendMail, sending] = useActionState<MailState, FormData>(requestLoginMail, { error: null, email: null, sent: 0 });
  // Welke verzending we tonen; "ander e-mailadres" zet dit terug zonder de status van de actie kwijt te raken.
  const [dismissed, setDismissed] = useState(0);
  const [code, checkCode, checking] = useActionState(loginWithCode, NO_ERROR);
  const [password, submitPassword, loggingIn] = useActionState(login, NO_ERROR);

  if (mode === "mail" && mail.email && mail.sent > dismissed) {
    return (
      <div className="card p-6">
        <h1 className="text-lg font-bold tracking-tight">Kijk in je mail</h1>
        <p className="mt-1 mb-4 text-sm text-zinc-600">
          We hebben een mail gestuurd naar <strong className="break-all">{mail.email}</strong>. Klik op de knop in de mail, of vul
          hier de code in.
        </p>
        <form action={checkCode} className="flex flex-col gap-3">
          <input type="hidden" name="next" value={next} />
          <input type="hidden" name="email" value={mail.email} />
          <div>
            <label className="label" htmlFor="code">Code uit de mail</label>
            <input
              id="code"
              name="code"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={14}
              autoFocus
              className="input text-center text-lg tracking-widest tabular-nums"
            />
          </div>
          <button disabled={checking} className="btn btn-primary py-2.5">
            {checking ? "Bezig…" : "Inloggen"}
          </button>
          <ErrorText>{code.error}</ErrorText>
        </form>
        <p className="mt-4 text-sm text-zinc-500">
          Geen mail? Kijk in je spam, en controleer of dit het adres is waarop je bent uitgenodigd.
        </p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm font-medium text-brand-700">
          <form action={sendMail}>
            <input type="hidden" name="email" value={mail.email} />
            <button disabled={sending} className="hover:underline">
              {sending ? "Versturen…" : "Stuur opnieuw"}
            </button>
          </form>
          <button type="button" onClick={() => setDismissed(mail.sent)} className="hover:underline">
            Ander e-mailadres
          </button>
        </div>
        <div className="mt-2" aria-live="polite">
          {mail.error ? (
            <ErrorText>{mail.error}</ErrorText>
          ) : (
            mail.sent > dismissed + 1 && <p className="text-sm text-emerald-700">Opnieuw verstuurd. Gebruik de nieuwste mail.</p>
          )}
        </div>
      </div>
    );
  }

  const byMail = mode === "mail";
  const busy = byMail ? sending : loggingIn;
  return (
    <div className="card p-6">
      <h1 className="mb-4 text-lg font-bold tracking-tight">Inloggen</h1>
      {linkError && !mail.error && !password.error && (
        <p className="mb-3 text-sm text-red-700" role="alert">Die link is verlopen of al gebruikt. Vraag hieronder een nieuwe aan.</p>
      )}
      <form action={byMail ? sendMail : submitPassword} className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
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
        {!byMail && (
          <div>
            <label className="label" htmlFor="password">Wachtwoord</label>
            <PasswordInput id="password" name="password" required autoComplete="current-password" />
          </div>
        )}
        <button disabled={busy} className="btn btn-primary mt-1 py-2.5">
          {busy ? "Bezig…" : byMail ? "Mail me een inloglink" : "Inloggen"}
        </button>
        <ErrorText>{byMail ? mail.error : password.error}</ErrorText>
      </form>
      {byMail && (
        <p className="mt-3 text-sm text-zinc-500">Geen wachtwoord nodig. Je blijft ingelogd zolang je Rondje af en toe opent.</p>
      )}
      <button
        type="button"
        onClick={() => setMode(byMail ? "wachtwoord" : "mail")}
        className="mt-4 text-sm font-medium text-brand-700 hover:underline"
      >
        {byMail ? "Ik gebruik een wachtwoord" : "Liever een link in mijn mail"}
      </button>
    </div>
  );
}

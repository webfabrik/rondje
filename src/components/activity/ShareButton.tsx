"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, Download, Link2Off, Share2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { createShare, deleteShare } from "@/lib/share-api";
import { shareUrl } from "@/lib/share";
import { CARD_FORMATS, CARD_THEMES, type CardFormat, type CardTheme } from "@/lib/share-card-formats";

/** Deelknop op de activiteitpagina: maakt een openbare link en een deelkaartje. */
export function ShareButton({
  activityId,
  title,
  initialToken,
  summary,
}: {
  activityId: string;
  title: string;
  initialToken: string | null;
  summary: string;
}) {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState(initialToken);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [format, setFormat] = useState<CardFormat>("vierkant");
  const [theme, setTheme] = useState<CardTheme>("donker");
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // De dialoog verschijnt pas na een klik, dus window bestaat dan (geen hydratieverschil).
  const url = token && typeof window !== "undefined" ? shareUrl(window.location.origin, token) : "";
  const cardUrl = token ? `/deel/${token}/kaartje?formaat=${format}&thema=${theme}` : "";

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const make = () => run(async () => setToken((await createShare(createClient(), activityId)).token));
  const revoke = () =>
    run(async () => {
      await deleteShare(createClient(), token!);
      setToken(null);
    });

  async function copy() {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  /** Deelt het kaartje als afbeelding met de link erbij (mobiel), anders alleen de link, anders kopiëren. */
  const nativeShare = () =>
    run(async () => {
      const text = `${title} op Rondje`;
      try {
        const blob = await fetch(cardUrl).then((r) => (r.ok ? r.blob() : null));
        const file = blob ? new File([blob], "rondje.png", { type: "image/png" }) : null;
        if (file && navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: text, text: `${text}\n${url}` });
          return;
        }
        if (navigator.share) {
          await navigator.share({ title: text, url });
          return;
        }
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return; // zelf geannuleerd
      }
      await copy();
    });

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn btn-secondary">
        <Share2 className="size-4" /> Delen
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-900/40 p-0 sm:items-center sm:p-4" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="deel-titel"
            className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:max-w-md sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 id="deel-titel" className="section-title">Activiteit delen</h2>
              <button onClick={() => setOpen(false)} className="btn btn-ghost btn-sm" aria-label="Sluiten">
                <X className="size-4" />
              </button>
            </div>

            {!token ? (
              <div className="flex flex-col gap-4">
                <p className="text-sm text-zinc-600">
                  Maak een openbare link naar deze activiteit. Iedereen met de link kan hem bekijken, ook zonder
                  account. Je kunt de link altijd weer intrekken.
                </p>
                <button onClick={make} disabled={busy} className="btn btn-primary">
                  <Share2 className="size-4" /> {busy ? "Bezig…" : "Deellink maken"}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div>
                  <div className="mb-2 flex flex-wrap gap-2">
                    <div className="inline-flex rounded-xl bg-zinc-100 p-1" role="group" aria-label="Formaat kaartje">
                      {CARD_FORMATS.map((f) => (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setFormat(f.key)}
                          aria-pressed={format === f.key}
                          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                            format === f.key ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-800"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <div className="inline-flex rounded-xl bg-zinc-100 p-1" role="group" aria-label="Kleur kaartje">
                      {CARD_THEMES.map((t) => (
                        <button
                          key={t.key}
                          type="button"
                          onClick={() => setTheme(t.key)}
                          aria-pressed={theme === t.key}
                          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                            theme === t.key ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-500 hover:text-zinc-800"
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element -- gegenereerde PNG, geen optimalisatie nodig */}
                  <img
                    key={cardUrl}
                    src={cardUrl}
                    alt="Deelkaartje"
                    className="mx-auto max-h-80 w-auto rounded-xl border border-zinc-200 bg-zinc-900"
                  />
                </div>

                <div className="flex gap-2">
                  <input className="input min-w-0 flex-1 text-sm" value={url} readOnly aria-label="Deellink" onFocus={(e) => e.target.select()} />
                  <button onClick={copy} className="btn btn-secondary shrink-0">
                    {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Gekopieerd" : "Kopiëren"}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button onClick={nativeShare} disabled={busy} className="btn btn-primary">
                    <Share2 className="size-4" /> Delen…
                  </button>
                  <a href={cardUrl} download={`rondje-${format}.png`} className="btn btn-secondary">
                    <Download className="size-4" /> Kaartje
                  </a>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 text-sm">
                  <span className="text-zinc-500">
                    Zichtbaar: {summary} ·{" "}
                    <Link href="/instellingen#delen" className="font-medium text-brand-700 underline">
                      aanpassen
                    </Link>
                  </span>
                  <button onClick={revoke} disabled={busy} className="btn btn-ghost btn-sm text-red-700">
                    <Link2Off className="size-4" /> Link intrekken
                  </button>
                </div>
              </div>
            )}
            {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
          </div>
        </div>
      )}
    </>
  );
}

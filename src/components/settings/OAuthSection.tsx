import Link from "next/link";
import type { Connection } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { connectMessage, type OAuthSource } from "@/lib/oauth-connect";
import { OAuthButtons } from "./OAuthButtons";

interface Props {
  source: OAuthSource;
  connection: Connection | null;
  /** Komt uit de URL na terugkeer van de bron. */
  result: string | null;
}

/** Een OAuth-bron (Polar, Wahoo) bij Instellingen → Koppelingen. */
export function OAuthSection({ source, connection, result }: Props) {
  const outcome = connectMessage(source, result);
  // "Gelukt" alleen tonen als de koppeling er echt is (de uitkomst staat in de URL en kan oud zijn).
  const message = outcome?.ok && !connection ? null : outcome;
  const broken = connection?.status === "error";
  return (
    <div className="mt-6 flex items-start gap-4 border-t border-zinc-100 pt-6">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-zinc-900 text-xs font-bold text-white">
        {source.label[0]}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{source.title}</span>
          {connection ? (
            <span className={`chip ${broken ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>
              {broken ? "Probleem" : "Gekoppeld"}
            </span>
          ) : (
            <span className="chip">Niet gekoppeld</span>
          )}
        </div>
        {message && (
          <p role="status" className={`mt-2 text-sm font-medium ${message.ok ? "text-emerald-700" : "text-red-700"}`}>
            {message.text}
          </p>
        )}
        <p className="mt-1 text-sm text-zinc-600">
          {connection
            ? connection.last_error
              ? `Probleem: ${connection.last_error}`
              : connection.last_synced_at
                ? `Laatst opgehaald: ${dateTime(connection.last_synced_at)}. ${source.schedule}`
                : "Wordt binnen 15 minuten voor het eerst opgehaald."
            : source.intro}
        </p>
        <OAuthButtons source={source} connected={!!connection} broken={broken} />
        <p className="mt-3 text-xs text-zinc-500">
          <Link href={`/help/${source.id}`} className="font-medium text-brand-700 underline">
            Help over {source.label}
          </Link>
        </p>
      </div>
    </div>
  );
}

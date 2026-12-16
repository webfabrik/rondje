import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { listHelp } from "@/lib/help-docs";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Help" };

export default async function HelpIndex() {
  const docs = await listHelp();
  return (
    <div className="flex flex-col">
      <PageHeader title="Help" subtitle="Hoe Rondje werkt, en waar je op moet letten." />
      <ul className="flex flex-col gap-2.5">
        {docs.map((d) => (
          <li key={d.slug}>
            <Link href={`/help/${d.slug}`} className="card card-hover flex items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{d.title}</div>
                {d.description && <div className="mt-0.5 text-sm text-zinc-500">{d.description}</div>}
              </div>
              <ChevronRight className="size-4 shrink-0 text-zinc-400" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

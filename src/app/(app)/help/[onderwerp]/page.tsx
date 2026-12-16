import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getHelp, listHelp } from "@/lib/help-docs";
import { PageHeader } from "@/components/ui/PageHeader";

export async function generateStaticParams() {
  return (await listHelp()).map((d) => ({ onderwerp: d.slug }));
}

export async function generateMetadata(props: PageProps<"/help/[onderwerp]">): Promise<Metadata> {
  const doc = await getHelp((await props.params).onderwerp);
  return { title: doc ? `${doc.title} · Help` : "Help" };
}

export default async function HelpTopic(props: PageProps<"/help/[onderwerp]">) {
  const doc = await getHelp((await props.params).onderwerp);
  if (!doc) notFound();
  return (
    <div className="flex flex-col">
      <Link href="/help" className="text-sm text-zinc-500 hover:text-zinc-800">
        ← Help
      </Link>
      <PageHeader title={doc.title} subtitle={doc.description} />
      {/* Inhoud komt uit docs/help in de eigen repo. */}
      <article className="card help-prose p-5 md:p-7" dangerouslySetInnerHTML={{ __html: doc.html }} />
    </div>
  );
}

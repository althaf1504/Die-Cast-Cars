import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { date } from "@shared/format";
import { publicDb } from "@/lib/supabase/public";

const getPolicy = cache(async (slug: string) =>
  (await publicDb().from("policies").select("*").eq("slug", slug).eq("published", true).maybeSingle()).data);

export async function generateMetadata({ params }: PageProps<"/policies/[slug]">): Promise<Metadata> {
  return { title: (await getPolicy((await params).slug))?.title };
}

export default async function PolicyPage({ params }: PageProps<"/policies/[slug]">) {
  const policy = await getPolicy((await params).slug);
  if (!policy) notFound();
  return (
    <article className="grid max-w-prose gap-5">
      <h1 className="shout">{policy.title}</h1>
      <div className="whitespace-pre-line leading-relaxed">{policy.body}</div>
      <p className="hint">Last updated {date(policy.updated_at)}</p>
    </article>
  );
}

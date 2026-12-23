import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import type { Tables } from "@/lib/database.types";
import { adminDb } from "@/lib/supabase/session";
import { savePolicy } from "../../actions";

export const metadata: Metadata = { title: "Pages" };

function PolicyForm({ p }: { p?: Tables<"policies"> }) {
  return (
    <ActionForm action={savePolicy.bind(null, p?.slug ?? null)} submit={p ? "Save page" : "Add page"} resets={!p} className="mt-4 grid gap-4">
      <label className="field">Title<input name="title" className="input" required defaultValue={p?.title} /></label>
      <label className="field">Text<textarea name="body" className="input min-h-80!" defaultValue={p?.body} /></label>
      <label className="field max-w-40">Place in the footer<input name="position" inputMode="numeric" className="input" defaultValue={p?.position ?? 0} /></label>
      <label className="flex items-center gap-2"><input type="checkbox" name="published" defaultChecked={p?.published} className="size-4 accent-enamel" />Published</label>
    </ActionForm>
  );
}

export default async function Policies() {
  const db = await adminDb();
  const { data, error } = await db.from("policies").select("*").order("position");
  if (error) throw new Error(error.message);
  return (
    <div className="grid gap-6">
      <div className="grid gap-2"><h1>Pages and policies</h1><p className="max-w-prose">Published pages are linked at the bottom of the store. The drafts are a starting point, not legal advice: replace the parts in [square brackets] and check that every promise is one you can keep.</p></div>
      {data.map((p) => <details key={p.slug} className="panel"><summary><strong>{p.title}</strong> <span className="hint ml-2">{p.published ? "Published" : "Draft, hidden"}</span></summary><PolicyForm p={p} /></details>)}
      <details className="panel"><summary className="font-bold">Add a page</summary><PolicyForm /></details>
    </div>
  );
}

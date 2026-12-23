import type { Metadata } from "next";
import { ActionForm } from "@shared/action-form";
import { Stars } from "@shared/stars";
import { date } from "@shared/format";
import { adminDb } from "@/lib/admin";
import { storeUrl } from "@/lib/store-url";
import { saveReview } from "@/app/actions";

export const metadata: Metadata = { title: "Reviews" };

export default async function Reviews() {
  const db = await adminDb();
  const { data, error } = await db.from("reviews").select("*, products(name, slug)").order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return (
    <div className="grid gap-6">
      <div className="grid gap-2"><h1>Reviews</h1><p className="max-w-prose">Customers can review an item once you mark its order delivered. Hide spam and abuse, but reply to honest criticism: hiding it can break consumer protection rules.</p></div>
      {data.length === 0 && <p>No reviews yet.</p>}
      {data.map((r) => (
        <article key={r.id} className="panel grid gap-3">
          <p className="flex flex-wrap items-center gap-x-3"><Stars value={r.rating} /><a className="link" href={storeUrl(`/product/${r.products.slug}`)} target="_blank">{r.products.name}</a><span className="hint">{r.display_name}, {date(r.created_at)}</span></p>
          {r.title && <h2 className="text-lg!">{r.title}</h2>}
          {r.body && <p className="whitespace-pre-line">{r.body}</p>}
          <ActionForm action={saveReview.bind(null, r.id)} submit="Save" plain>
            <label className="field">Your public reply<textarea name="reply" className="input min-h-20!" defaultValue={r.reply} maxLength={3000} /></label>
            <label className="flex items-center gap-2"><input type="checkbox" name="hidden" defaultChecked={r.status === "hidden"} className="size-4 accent-volt" />Hide this review</label>
          </ActionForm>
        </article>
      ))}
    </div>
  );
}

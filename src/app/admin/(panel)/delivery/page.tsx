import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import type { Tables } from "@/lib/database.types";
import { money } from "@/lib/format";
import { adminDb } from "@/lib/supabase/session";
import { saveDelivery } from "../../actions";

export const metadata: Metadata = { title: "Delivery" };
type Method = Tables<"delivery_methods">;

function DeliveryForm({ m }: { m?: Method }) {
  return (
    <ActionForm action={saveDelivery.bind(null, m?.id ?? null)} submit={m ? "Save option" : "Add option"} resets={!m} className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="field">Name<input name="name" className="input" required defaultValue={m?.name} placeholder="Express delivery" /></label>
      <label className="field">Description<input name="description" className="input" defaultValue={m?.description} /></label>
      <label className="field">Price (₹)<input name="price" inputMode="decimal" className="input" required defaultValue={m ? m.price / 100 : ""} /></label>
      <label className="field">Free on orders above (₹)<input name="free_above" inputMode="decimal" className="input" defaultValue={m?.free_above ? m.free_above / 100 : ""} /><small>Blank means never free.</small></label>
      <label className="field">Quickest (days)<input name="min_days" inputMode="numeric" className="input" required defaultValue={m?.min_days} /></label>
      <label className="field">Longest (days)<input name="max_days" inputMode="numeric" className="input" required defaultValue={m?.max_days} /></label>
      <label className="field">Place in the list<input name="position" inputMode="numeric" className="input" defaultValue={m?.position ?? 0} /><small>The lowest number is chosen by default.</small></label>
      <label className="flex items-center gap-2 self-center"><input type="checkbox" name="active" defaultChecked={m?.active ?? true} className="size-4 accent-enamel" />Offer this at checkout</label>
    </ActionForm>
  );
}

export default async function Delivery() {
  const db = await adminDb();
  const { data, error } = await db.from("delivery_methods").select("*").order("position").order("id");
  if (error) throw new Error(error.message);
  return (
    <div className="grid gap-6">
      <div className="grid gap-2"><h1>Delivery</h1><p className="max-w-prose">The options customers pick from at checkout. Changes apply to new orders only. Move an order along from its own page.</p></div>
      {!data.some((m) => m.active) && <p className="error">No option is turned on, so nobody can check out.</p>}
      {data.map((m) => (
        <details key={m.id} className="panel"><summary><strong>{m.name}</strong> <span className="hint ml-2">{m.price ? money(m.price) : "Free"}, {m.min_days} to {m.max_days} days{!m.active && ", turned off"}</span></summary><DeliveryForm m={m} /></details>
      ))}
      <details className="panel"><summary className="font-bold">Add a delivery option</summary><DeliveryForm /></details>
    </div>
  );
}

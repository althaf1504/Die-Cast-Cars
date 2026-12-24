import type { Metadata } from "next";
import { ActionForm } from "@shared/action-form";
import type { Tables } from "@shared/database.types";
import { money } from "@shared/format";
import { adminDb } from "@/lib/admin";
import { saveDelivery, saveGift, saveSupplierDays, saveZone } from "@/app/actions";

export const metadata: Metadata = { title: "Delivery" };
type Method = Tables<"delivery_methods">;

function DeliveryForm({ m }: { m?: Method }) {
  return (
    <ActionForm action={saveDelivery.bind(null, m?.id ?? null)} submit={m ? "Save option" : "Add option"} resets={!m} className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="field">Name<input name="name" className="input" required defaultValue={m?.name} placeholder="Express delivery" /></label>
      <label className="field">Description<input name="description" className="input" defaultValue={m?.description} /></label>
      <label className="field">Price (₹)<input name="price" inputMode="decimal" className="input" required defaultValue={m ? m.price / 100 : ""} /></label>
      <label className="field">Free on orders of (₹) or more<input name="free_above" inputMode="decimal" className="input" defaultValue={m?.free_above ? m.free_above / 100 : ""} /><small>Blank means never free.</small></label>
      <label className="field">Quickest (days)<input name="min_days" inputMode="numeric" className="input" required defaultValue={m?.min_days} /></label>
      <label className="field">Longest (days)<input name="max_days" inputMode="numeric" className="input" required defaultValue={m?.max_days} /></label>
      <label className="field">Place in the list<input name="position" inputMode="numeric" className="input" defaultValue={m?.position ?? 0} /><small>The lowest number is chosen by default.</small></label>
      <label className="flex items-center gap-2 self-center"><input type="checkbox" name="active" defaultChecked={m?.active ?? true} className="size-4 accent-volt" />Offer this at checkout</label>
      <label className="flex items-start gap-2 sm:col-span-2"><input type="checkbox" name="by_pin" defaultChecked={m?.by_pin} className="mt-1 size-4 accent-volt" /><span>Take the days from the PIN code table below<br /><span className="hint">The quickest and longest days above are then not used.</span></span></label>
    </ActionForm>
  );
}

export default async function Delivery() {
  const db = await adminDb();
  const [methods, zones, settings] = await Promise.all([
    db.from("delivery_methods").select("*").order("position").order("id"),
    db.from("delivery_zones").select("*").order("position").order("id"),
    db.from("store_settings").select("supplier_days, gift_on, gift_price").single(),
  ]);
  const failed = [methods, zones, settings].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const data = methods.data!;
  return (
    <div className="grid gap-6">
      <div className="grid gap-2"><h1>Delivery</h1><p className="max-w-prose">The options customers pick from at checkout. Changes apply to new orders only. Move an order along from its own page.</p></div>
      {!data.some((m) => m.active) && <p className="error">No option is turned on, so nobody can check out.</p>}
      {data.map((m) => (
        <details key={m.id} className="panel"><summary><strong>{m.name}</strong> <span className="hint ml-2">{m.price ? money(m.price) : "Free"}, {m.by_pin ? "days by PIN code" : `${m.min_days} to ${m.max_days} days`}{!m.active && ", turned off"}</span></summary><DeliveryForm m={m} /></details>
      ))}
      <details className="panel"><summary className="font-bold">Add a delivery option</summary><DeliveryForm /></details>
      <section className="grid gap-3">
        <h2>Days by PIN code, sent from Andhra Pradesh</h2>
        <p className="max-w-prose">Count from the day of the order to the day it arrives, packing included. The first numbers are estimates, so correct them once you know your courier. The place whose PIN codes match most closely is used.</p>
        {zones.data!.map((z) => (
          <ActionForm key={z.id} action={saveZone.bind(null, z.id)} submit="Save" plain className="panel flex flex-wrap items-end gap-3">
            <label className="field min-w-52 grow">Place<input name="name" className="input" required maxLength={80} defaultValue={z.name} /></label>
            <label className="field w-24">Quickest<input name="min_days" inputMode="numeric" className="input" required defaultValue={z.min_days} /></label>
            <label className="field w-24">Longest<input name="max_days" inputMode="numeric" className="input" required defaultValue={z.max_days} /></label>
            {z.prefixes.length ? <label className="field basis-full">PIN codes starting with<input name="prefixes" className="input" required defaultValue={z.prefixes.join(", ")} /></label> : <p className="hint basis-full">Every PIN code that no other place covers.</p>}
          </ActionForm>
        ))}
      </section>
      <section className="grid gap-3">
        <h2>Cars you buy after the order</h2>
        <ActionForm action={saveSupplierDays} submit="Save" plain className="panel flex flex-wrap items-end gap-3">
          <label className="field max-w-md">Extra days<input name="supplier_days" inputMode="numeric" className="input w-24!" required defaultValue={settings.data!.supplier_days} /><small>How long your supplier takes to hand a car over. It is added when you have none in stock and keep selling.</small></label>
        </ActionForm>
      </section>
      <section className="grid gap-3">
        <h2>Gift wrapping</h2>
        <ActionForm action={saveGift} submit="Save" plain className="panel grid gap-4">
          <label className="flex items-start gap-2"><input type="checkbox" name="gift_on" defaultChecked={settings.data!.gift_on} className="mt-1 size-4 accent-volt" /><span>Offer gift wrapping at checkout<br /><span className="hint">Customers are promised wrapping, their own note and no price in the parcel. Turn it on only when whoever packs the order can do all three.</span></span></label>
          <label className="field max-w-xs">Price (₹)<input name="gift_price" inputMode="decimal" className="input w-28!" required defaultValue={settings.data!.gift_price / 100} /><small>For each order. 0 makes it free.</small></label>
        </ActionForm>
      </section>
    </div>
  );
}

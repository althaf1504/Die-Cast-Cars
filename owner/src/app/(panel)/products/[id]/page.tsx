import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@shared/action-form";
import { accentOf, toLocalInput } from "@shared/format";
import { adminDb } from "@/lib/admin";
import { storeUrl } from "@/lib/store-url";
import { saveProduct } from "@/app/actions";
import { MediaManager } from "./media";

export const metadata: Metadata = { title: "Product" };
const rupees = (paise: number | null | undefined) => (paise == null ? "" : String(paise / 100));

export default async function ProductAdmin({ params, searchParams }: PageProps<"/products/[id]">) {
  const db = await adminDb();
  const { id: raw } = await params;
  const { partial } = await searchParams;
  const [{ data: categories }, { data: named }] = await Promise.all([
    db.from("categories").select("id, name").order("position").order("name"),
    db.from("products").select("series").neq("series", "").order("series").limit(1000),
  ]);
  const series = [...new Set(named?.map((x) => x.series))];
  const load = async (id: number) => {
    const { data, error } = await db.from("products").select("*, product_images(*), product_sourcing(*)").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    return data ?? notFound();
  };
  if (raw !== "new" && !/^\d{1,15}$/.test(raw)) notFound();
  const p = raw === "new" ? null : await load(Number(raw));
  const s = p?.product_sourcing;
  return (
    <div className="grid gap-8">
      <header className="grid gap-1">
        <Link href="/products" className="link w-fit">All products</Link>
        <h1>{p ? p.name : "Add a product"}</h1>
        {p?.status === "active" && <a href={storeUrl(`/product/${p.slug}`)} target="_blank" className="link w-fit">See it in the store</a>}
        {partial && <p className="error">The product was created, but its supplier details did not save. Check them and save again.</p>}
      </header>
      {p ? <MediaManager productId={p.id} media={[...p.product_images].sort((a, b) => a.position - b.position)} /> : <p>Save the product first, then add its photos and videos.</p>}
      <ActionForm key={p?.updated_at} action={saveProduct.bind(null, p?.id ?? null)} submit={p ? "Save product" : "Create product"} className="grid gap-8">
        <fieldset className="panel grid gap-4 sm:grid-cols-2">
          <legend className="float-left mb-2 text-xl font-extrabold sm:col-span-full">Details</legend>
          <label className="field clear-both sm:col-span-2">Name<input name="name" className="input" required maxLength={160} defaultValue={p?.name} /></label>
          <label className="field">Brand<input name="brand" className="input" defaultValue={p?.brand} placeholder="Maisto" /></label>
          <label className="field">Scale<input name="scale" className="input" defaultValue={p?.scale} placeholder="1:24" /></label>
          <label className="field">Length (mm)<input name="length_mm" inputMode="numeric" className="input" defaultValue={p?.length_mm ?? ""} placeholder="70" /><small>Measure the model from end to end. The store draws it beside a hand and a coin. Blank means it is worked out from the scale.</small></label>
          <label className="field">Series<input name="series" className="input" maxLength={80} list="series" defaultValue={p?.series} placeholder="Night Racers" /><datalist id="series">{series.map((x) => <option key={x} value={x} />)}</datalist><small>Use the same name on every car of a set. Customers see which ones they are missing.</small></label>
          <label className="field">Category<select name="category_id" className="input" defaultValue={p?.category_id ?? ""}><option value="">None</option>{categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="field">Item code<input name="sku" className="input" defaultValue={p?.sku} maxLength={60} /><small>Leave blank and one is made for you.</small></label>
          <label className="field sm:col-span-2">Description<textarea name="description" className="input min-h-40!" defaultValue={p?.description} /></label>
        </fieldset>
        <fieldset className="panel grid gap-4 sm:grid-cols-3">
          <legend className="float-left mb-2 text-xl font-extrabold sm:col-span-full">Price and discount</legend>
          <label className="field clear-both sm:col-span-3 sm:max-w-60">Usual price (₹)<input name="price" inputMode="decimal" className="input" required defaultValue={rupees(p?.price)} /></label>
          <label className="field">Discount (%)<input name="discount_percent" type="number" min={0} max={100} step={1} className="input" defaultValue={p?.discount_percent ?? 0} /><small>0 shows only the usual price. Above 0, the usual price is struck through.</small></label>
          <label className="field">Discount starts<input name="sale_starts_at" type="datetime-local" className="input" defaultValue={toLocalInput(p?.sale_starts_at ?? null)} /><small>Blank means now.</small></label>
          <label className="field">Discount ends<input name="sale_ends_at" type="datetime-local" className="input" defaultValue={toLocalInput(p?.sale_ends_at ?? null)} /><small>Blank means it keeps running.</small></label>
        </fieldset>
        <fieldset className="panel grid gap-4 sm:grid-cols-2">
          <legend className="float-left mb-2 text-xl font-extrabold sm:col-span-full">Stock and supplier</legend>
          <label className="field clear-both">Units you have<input name="stock" inputMode="numeric" className="input" defaultValue={p?.stock ?? 0} /><small>Goes down with each order. At 0 the store shows “Sold out”.</small></label>
          <input type="hidden" name="stock_before" value={p?.stock ?? ""} />
          <label className="flex items-start gap-2 self-center"><input type="checkbox" name="sell_without_stock" defaultChecked={p?.sell_without_stock} className="mt-1 size-4 accent-volt" /><span><strong>Keep selling at zero stock</strong><br /><span className="hint">For drop shipping. Orders go on your buying list.</span></span></label>
          <label className="field sm:col-span-2 sm:max-w-80">Goes on sale at<input name="launch_at" type="datetime-local" className="input" defaultValue={toLocalInput(p?.launch_at ?? null)} /><small>For a limited drop. Until then the store shows a countdown and the units you have, and nobody can buy it. Blank means straight away.</small></label>
          <label className="field">Supplier<input name="supplier_name" className="input" defaultValue={s?.supplier_name} /></label>
          <label className="field">What you pay (₹)<input name="cost" inputMode="decimal" className="input" defaultValue={rupees(s?.cost)} /></label>
          <label className="field sm:col-span-2">Supplier link<input name="supplier_url" type="url" className="input" placeholder="https://" defaultValue={s?.supplier_url} /></label>
          <label className="field sm:col-span-2">Supplier notes<textarea name="supplier_notes" className="input" defaultValue={s?.notes} /><small>Customers never see supplier details.</small></label>
        </fieldset>
        <fieldset className="panel grid gap-4 sm:grid-cols-2">
          <legend className="float-left mb-2 text-xl font-extrabold sm:col-span-full">Where it shows</legend>
          <label className="field clear-both">Status<select name="status" className="input" defaultValue={p?.status ?? "draft"}><option value="draft">Draft, hidden from the store</option><option value="active">On sale</option><option value="archived">Archived, no longer sold</option></select></label>
          <label className="flex items-center gap-2 self-center"><input type="checkbox" name="featured" defaultChecked={p?.featured} className="size-4 accent-volt" />Feature it at the top of the home page</label>
          {p && <label className="field">Colour behind it in the store<input name="accent" type="color" className="input p-1!" defaultValue={accentOf(p.accent)} /><small>Taken from your first photo. Change it if another suits the car better.</small></label>}
          {p && <input type="hidden" name="accent_before" value={accentOf(p.accent)} />}
        </fieldset>
      </ActionForm>
    </div>
  );
}

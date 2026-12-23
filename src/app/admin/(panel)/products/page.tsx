import type { Metadata } from "next";
import Link from "next/link";
import { Photo, photosOf } from "@/components/photo";
import { percentOff, Price } from "@/components/product-card";
import { LOW_STOCK } from "@/lib/format";
import { adminDb } from "@/lib/supabase/session";
import { BULK_FORM, BulkDiscount } from "./bulk-discount";
import { StockCell } from "./stock-cell";

export const metadata: Metadata = { title: "Products" };
const SIZE = 50;
const LABEL: Record<string, string> = { draft: "Draft", active: "On sale", archived: "Archived" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function Products({ searchParams }: PageProps<"/admin/products">) {
  const db = await adminDb();
  const params = await searchParams;
  const q = one(params.q).trim().toLowerCase().slice(0, 100), page = Math.max(Math.trunc(Number(one(params.page))) || 1, 1);
  let query = db.from("products").select("*, current_price, product_images(url, alt, position, kind, plain)", { count: "exact" });
  const low = params.low !== undefined;
  if (low) query = query.lt("stock", LOW_STOCK).eq("sell_without_stock", false).neq("status", "archived");
  if (q) query = query.ilike("search", `%${q.replace(/[\\%_]/g, "\\$&")}%`);
  const { data, error, count } = await query.order("created_at", { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1);
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  const products = data ?? [];
  const off = (p: (typeof products)[number]) => percentOff(p.price, p.current_price as unknown as number);
  const link = (to: number) => `/admin/products?${new URLSearchParams({ q, ...(low && { low: "1" }), page: String(to) })}`;
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1>Products</h1>
        <div className="flex flex-wrap items-end gap-3">
          <form className="flex items-end gap-2"><label className="field">Find a product<input name="q" type="search" defaultValue={q} className="input" /></label><button className="btn btn-plain">Find</button></form>
          <Link href="/admin/products/new" className="btn">Add product</Link>
        </div>
      </div>
      <nav aria-label="Filter products" className="flex gap-5">
        <Link href="/admin/products" aria-current={low ? undefined : "page"} className={low ? "hover:underline" : "border-b-4 border-sun font-bold"}>All</Link>
        <Link href="/admin/products?low=1" aria-current={low ? "page" : undefined} className={low ? "border-b-4 border-sun font-bold" : "hover:underline"}>Below {LOW_STOCK} left</Link>
      </nav>
      {products.length > 0 && <BulkDiscount />}
      {products.length === 0 ? <p>{low ? "Nothing is running low." : q ? "No product matches that." : "Add your first product to open the store."}</p> : (
        <div className="panel overflow-x-auto p-0!"><table className="table">
          <thead><tr><th><span className="sr-only">Tick</span></th><th>Product</th><th>Price</th><th className="num">In stock</th><th>Status</th></tr></thead>
          <tbody>{products.map((p) => (
            <tr key={p.id}>
              <td><input type="checkbox" form={BULK_FORM} name="product" value={p.id} aria-label={`Tick ${p.name}`} className="mt-3 size-5 accent-volt" /></td>
              <td className="flex items-center gap-3"><div className="relative h-12 w-16 shrink-0"><Photo src={photosOf(p.product_images)[0]?.url} alt="" sizes="64px" className="absolute inset-0 h-full w-full object-contain text-[0.6rem]" /></div>
                <span><Link className="link font-bold" href={`/admin/products/${p.id}`}>{p.name}</Link><br /><span className="hint">{p.sku}</span></span></td>
              <td><Price price={p.price} current={p.current_price as unknown as number} />{off(p) > 0 && <><br /><span className="hint">{off(p)}% off</span></>}</td>
              <td className="num"><StockCell key={p.stock} id={p.id} name={p.name} stock={p.stock} anyway={p.sell_without_stock} /></td>
              <td>{LABEL[p.status]}{p.featured && <><br /><span className="hint">on the home page</span></>}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {(count ?? 0) > SIZE && <nav aria-label="Pages" className="flex justify-between">{page > 1 ? <Link className="btn btn-plain" href={link(page - 1)}>Previous page</Link> : <span />}{page * SIZE < (count ?? 0) && <Link className="btn btn-plain" href={link(page + 1)}>Next page</Link>}</nav>}
    </div>
  );
}

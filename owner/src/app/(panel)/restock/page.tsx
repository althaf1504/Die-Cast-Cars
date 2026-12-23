import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@shared/auto-refresh";
import { LOW_STOCK } from "@shared/format";
import { photosOf } from "@shared/photo";
import { Thumb } from "@/components/thumb";
import { adminDb } from "@/lib/admin";
import { getRestock } from "@/lib/restock";
import { getWaiting } from "@/lib/waiting";
import { StockCell } from "../products/stock-cell";

export const metadata: Metadata = { title: "Restock" };
type Rows = Awaited<ReturnType<typeof getRestock>>["low"];

function StockTable({ rows, sold, waiting }: { rows: Rows; sold: Map<number | null, number | null>; waiting: Map<number, number> }) {
  return (
    <div className="panel overflow-x-auto p-0!"><table className="table">
      <thead><tr><th>Product</th><th className="num">People waiting</th><th className="num max-sm:hidden">Sold so far</th><th className="max-sm:hidden">Supplier</th><th className="num">Units you have</th></tr></thead>
      <tbody>{rows.map((p) => {
        const s = p.product_sourcing;
        return (
          <tr key={p.id}>
            <td><div className="flex items-center gap-3"><Thumb url={photosOf(p.product_images)[0]?.url} />
              <span><Link className="link font-semibold" href={`/products/${p.id}`}>{p.name}</Link><br /><span className="hint">{p.sku}</span></span></div></td>
            <td className="num">{waiting.get(p.id) ? <strong>{waiting.get(p.id)}</strong> : 0}</td>
            <td className="num max-sm:hidden">{sold.get(p.id) ?? 0}</td>
            <td className="max-sm:hidden">{s?.supplier_url ? <a className="link" href={s.supplier_url} target="_blank" rel="noreferrer">{s.supplier_name || "Open supplier"}</a> : s?.supplier_name || "Not set"}</td>
            <td className="num"><StockCell key={p.stock} id={p.id} name={p.name} stock={p.stock} anyway={false} /></td>
          </tr>
        );
      })}</tbody>
    </table></div>
  );
}

export default async function Restock() {
  const [{ soldOut: out, low }, list] = await Promise.all([getRestock(), getWaiting()]);
  const waiting = new Map(list.map((w) => [w.product_id, w.people]));
  const soldOut = [...out].sort((a, b) => (waiting.get(b.id) ?? 0) - (waiting.get(a.id) ?? 0)); // most wanted first
  const ids = [...soldOut, ...low].map((p) => p.id);
  const { data, error } = await (await adminDb()).from("product_sales").select("product_id, units").in("product_id", ids);
  if (error) throw new Error(error.message);
  const sold = new Map(data.map((r) => [r.product_id, r.units]));
  return (
    <div className="grid gap-8">
      <AutoRefresh seconds={30} />
      <div className="grid gap-2">
        <h1>Restock</h1>
        <p className="max-w-prose">When new units arrive, type the total you now have and save. The store updates at once. People waiting for a car then show up in your <Link className="link" href="/waiting">waiting list</Link> to be told.</p>
      </div>
      <section className="grid gap-3">
        <h2>Sold out: {soldOut.length}</h2>
        {soldOut.length ? <StockTable rows={soldOut} sold={sold} waiting={waiting} /> : <p>Nothing on sale is at 0.</p>}
      </section>
      <section className="grid gap-3">
        <h2>Running low, 1 to {LOW_STOCK - 1} left: {low.length}</h2>
        {low.length ? <StockTable rows={low} sold={sold} waiting={waiting} /> : <p>Nothing is running low.</p>}
      </section>
      <p className="hint max-w-prose">Only products that are on sale appear here. Ones you keep selling at zero stock are under <Link className="link" href="/buying">To buy</Link> when an order needs them.</p>
    </div>
  );
}

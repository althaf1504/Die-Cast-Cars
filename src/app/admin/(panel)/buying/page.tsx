import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { money } from "@/lib/format";
import { adminDb } from "@/lib/supabase/session";
import { markSourced } from "../../actions";

export const metadata: Metadata = { title: "To buy" };

export default async function Buying() {
  const db = await adminDb();
  const { data, error } = await db.from("items_needed").select("*").order("units_to_buy", { ascending: false }).order("name");
  if (error) throw new Error(error.message);
  const cost = data.reduce((sum, i) => sum + (i.cost ?? 0) * (i.units_to_buy ?? 0), 0);
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1>What your orders need</h1>
        <p className="max-w-prose">Every item in paid orders that have not shipped. “To buy” is what your own stock does not cover.{cost > 0 && <> Buying it all costs about <strong>{money(cost)}</strong>.</>}</p>
      </div>
      {data.length === 0 ? <p>No open orders, so there is nothing to buy or pack.</p> : (
        <div className="panel overflow-x-auto p-0!"><table className="table">
          <thead><tr><th>Item</th><th className="num">Orders</th><th className="num">To ship</th><th className="num">To buy</th><th>Supplier</th><th /></tr></thead>
          <tbody>{data.map((i) => (
            <tr key={i.product_id}>
              <td><Link className="link font-bold" href={`/admin/products/${i.product_id}`}>{i.name}</Link><br /><span className="hint">{i.sku}, {i.stock} more in stock</span></td>
              <td className="num">{i.orders}</td><td className="num">{i.units_to_ship}</td><td className="num text-lg font-extrabold">{i.units_to_buy}</td>
              <td>{i.supplier_url ? <a className="link" href={i.supplier_url} target="_blank" rel="noreferrer">{i.supplier_name || "Open supplier"}</a> : i.supplier_name || "Not set"}{i.cost != null && <><br /><span className="hint">{money(i.cost)} each</span></>}</td>
              <td>{!!i.units_to_buy && <ActionForm action={markSourced.bind(null, i.item_ids ?? [])} submit={`Mark ${i.units_to_buy} bought`} plain confirm={`Mark ${i.units_to_buy} of ${i.name} as bought from the supplier?`} />}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </div>
  );
}

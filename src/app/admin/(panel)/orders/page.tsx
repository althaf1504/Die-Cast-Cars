import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { dateTime, money, PAYMENT, STATUS } from "@/lib/format";
import { adminDb } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Orders" };
const SIZE = 50;
const TABS = [["open", "To ship"], ["moving", "On the way"], ["delivered", "Delivered"], ["pending_payment", "Unpaid"], ["cancelled", "Cancelled"], ["returned", "Returned"], ["refund_due", "Refund due"], ["", "All"]];
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function Orders({ searchParams }: PageProps<"/admin/orders">) {
  const db = await adminDb();
  const params = await searchParams;
  const status = one(params.status), q = one(params.q).trim().slice(0, 100), page = Math.max(Math.trunc(Number(one(params.page))) || 1, 1);
  let query = db.from("orders").select("id, number, customer_name, city, status, payment_status, total, created_at, order_items(quantity)", { count: "exact" });
  if (status === "open") query = query.in("status", ["confirmed", "processing"]);
  else if (status === "moving") query = query.in("status", ["shipped", "out_for_delivery"]);
  else if (status === "refund_due") query = query.eq("payment_status", "refund_due");
  else if (status) query = query.eq("status", status);
  // Characters that mean something in a filter are dropped, not escaped: none occur in these fields.
  const term = q.replace(/[^\p{L}\p{N}@.+_ -]/gu, "").replace(/_/g, "\\_");
  if (term) query = query.or(["number", "customer_name", "email", "phone"].map((f) => `${f}.ilike."%${term}%"`).join(","));
  const { data, error, count } = await query.order("created_at", { ascending: status !== "open" ? false : true }).range((page - 1) * SIZE, page * SIZE - 1);
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  const orders = data ?? [];
  const link = (values: Record<string, string>) => `/admin/orders?${new URLSearchParams(values)}`;
  return (
    <div className="grid gap-6">
      <AutoRefresh seconds={30} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1>Orders</h1>
        <form className="flex items-end gap-2"><label className="field">Find an order<input name="q" type="search" defaultValue={q} placeholder="Number, name, email or phone" className="input sm:w-72!" /></label><button className="btn btn-plain">Find</button></form>
      </div>
      <nav aria-label="Filter orders" className="flex flex-wrap gap-x-5 gap-y-2">
        {TABS.map(([value, label]) => <Link key={label} href={value ? link({ status: value }) : "/admin/orders"} aria-current={status === value ? "page" : undefined} className={status === value ? "border-b-4 border-paint font-bold" : "hover:underline"}>{label}</Link>)}
      </nav>
      {orders.length === 0 ? <p>No orders here.</p> : (
        <div className="panel overflow-x-auto p-0!">
          <table className="table">
            <thead><tr><th>Order</th><th>Customer</th><th className="num">Items</th><th className="num">Total</th><th>Payment</th><th>Status</th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td><Link href={`/admin/orders/${o.id}`} className="link font-bold">{o.number}</Link><br /><span className="hint whitespace-nowrap">{dateTime(o.created_at)}</span></td>
                  <td>{o.customer_name}<br /><span className="hint">{o.city}</span></td>
                  <td className="num">{o.order_items.reduce((sum, i) => sum + i.quantity, 0)}</td>
                  <td className="num">{money(o.total ?? 0)}</td>
                  <td className={o.payment_status === "refund_due" ? "error" : ""}>{PAYMENT[o.payment_status]}</td>
                  <td>{STATUS[o.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(count ?? 0) > SIZE && (
        <nav aria-label="Pages" className="flex justify-between">
          {page > 1 ? <Link className="btn btn-plain" href={link({ status, q, page: String(page - 1) })}>Previous page</Link> : <span />}
          {page * SIZE < (count ?? 0) && <Link className="btn btn-plain" href={link({ status, q, page: String(page + 1) })}>Next page</Link>}
        </nav>
      )}
    </div>
  );
}

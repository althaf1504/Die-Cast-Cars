import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { LOW_STOCK, money } from "@/lib/format";
import { paymentProvider } from "@/lib/payments";
import { adminDb } from "@/lib/supabase/session";

export default async function Today() {
  const db = await adminDb();
  const count = { count: "exact" as const, head: true };
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const [toShip, refunds, needed, low, sales, best] = await Promise.all([
    db.from("orders").select("id", count).in("status", ["confirmed", "processing"]),
    db.from("orders").select("id", count).eq("payment_status", "refund_due"),
    db.from("items_needed").select("units_to_buy").gt("units_to_buy", 0),
    db.from("products").select("id, name, stock").eq("status", "active").eq("sell_without_stock", false).lt("stock", LOW_STOCK).order("stock").limit(12),
    db.rpc("sales_since", { p_since: since.toISOString() }).single(),
    db.from("product_sales").select("*").order("units", { ascending: false }).limit(5),
  ]);
  const failed = [toShip, refunds, needed, low, sales, best].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const toBuy = (needed.data ?? []).reduce((sum, r) => sum + (r.units_to_buy ?? 0), 0);
  const jobs = [
    { n: toShip.count ?? 0, one: "order to ship", many: "orders to ship", href: "/admin/orders?status=open" },
    { n: toBuy, one: "unit to buy from suppliers", many: "units to buy from suppliers", href: "/admin/buying" },
    { n: refunds.count ?? 0, one: "refund to send", many: "refunds to send", href: "/admin/orders?status=refund_due" },
  ];
  return (
    <div className="grid gap-10">
      <AutoRefresh seconds={30} />
      <h1>Today</h1>
      {!paymentProvider() && <p className="panel border-l-8 border-sun">Checkout is closed. It opens once the Razorpay keys are added to the site’s settings on Vercel.</p>}
      <ul className="grid gap-3">
        {jobs.map((j) => (
          <li key={j.href}><Link href={j.href} className="text-xl hover:underline"><strong className="mr-2 inline-block min-w-10 text-3xl tabular-nums">{j.n}</strong>{j.n === 1 ? j.one : j.many}</Link></li>
        ))}
      </ul>
      <section className="grid gap-2">
        <h2>Last 30 days</h2>
        <p><strong>{money(Number(sales.data?.revenue ?? 0))}</strong> from {sales.data?.orders ?? 0} paid {sales.data?.orders === 1 ? "order" : "orders"}</p>
      </section>
      <div className="grid gap-8 lg:grid-cols-2">
        <section className="grid content-start gap-3">
          <h2>Best sellers</h2>
          {best.data!.length === 0 ? <p>No sales yet.</p> : (
            <table className="table panel"><thead><tr><th>Product</th><th className="num">Sold</th><th className="num">Revenue</th></tr></thead>
              <tbody>{best.data!.map((p) => <tr key={p.product_id}><td>{p.name}</td><td className="num">{p.units}</td><td className="num">{money(Number(p.revenue))}</td></tr>)}</tbody></table>
          )}
        </section>
        <section className="grid content-start gap-3">
          <h2>Below {LOW_STOCK} left</h2>
          {low.data!.length === 0 ? <p>Nothing is running low.</p> : (
            <table className="table panel"><thead><tr><th>Product</th><th className="num">Left</th></tr></thead>
              <tbody>{low.data!.map((p) => <tr key={p.id}><td><Link className="link" href={`/admin/products/${p.id}`}>{p.name}</Link></td><td className="num">{p.stock || <strong className="text-stop">Sold out</strong>}</td></tr>)}</tbody></table>
          )}
          {low.data!.length > 0 && <p><Link className="link" href="/admin/products?low=1">Update quantities</Link></p>}
        </section>
      </div>
    </div>
  );
}

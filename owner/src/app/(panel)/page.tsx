import Link from "next/link";
import { AutoRefresh } from "@shared/auto-refresh";
import { money } from "@shared/format";
import { adminDb } from "@/lib/admin";
import { getRestock } from "@/lib/restock";
import { getWaiting } from "@/lib/waiting";

export default async function Today() {
  const db = await adminDb();
  const count = { count: "exact" as const, head: true };
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const [toShip, refunds, needed, { soldOut, low }, sales, best, waiting] = await Promise.all([
    db.from("orders").select("id", count).in("status", ["confirmed", "processing"]),
    db.from("orders").select("id", count).eq("payment_status", "refund_due"),
    db.from("items_needed").select("units_to_buy").gt("units_to_buy", 0),
    getRestock(),
    db.rpc("sales_since", { p_since: since.toISOString() }).single(),
    db.from("product_sales").select("*").order("units", { ascending: false }).limit(5),
    getWaiting(),
  ]);
  const failed = [toShip, refunds, needed, sales, best].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const toBuy = (needed.data ?? []).reduce((sum, r) => sum + (r.units_to_buy ?? 0), 0);
  const short = [...soldOut, ...low];
  const toTell = waiting.filter((w) => w.ready).reduce((sum, w) => sum + w.people, 0);
  const jobs = [
    { n: toShip.count ?? 0, one: "order to ship", many: "orders to ship", href: "/orders?status=open" },
    { n: toBuy, one: "unit to buy from suppliers", many: "units to buy from suppliers", href: "/buying" },
    { n: soldOut.length, one: "product sold out", many: "products sold out", href: "/restock" },
    { n: low.length, one: "product running low", many: "products running low", href: "/restock" },
    { n: toTell, one: "person to tell that a car is available", many: "people to tell that a car is available", href: "/waiting" },
    { n: refunds.count ?? 0, one: "refund to send", many: "refunds to send", href: "/orders?status=refund_due" },
  ];
  return (
    <div className="grid gap-8">
      <AutoRefresh seconds={30} />
      <h1>Today</h1>
      <ul className="panel max-w-lg divide-y divide-line p-0!">
        {jobs.map((j) => (
          <li key={j.many}><Link href={j.href} className="flex items-baseline gap-3 px-4 py-2.5 hover:bg-paper"><strong className="min-w-8 text-right text-xl tabular-nums">{j.n}</strong>{j.n === 1 ? j.one : j.many}</Link></li>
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
          <h2>Restock first</h2>
          {short.length === 0 ? <p>Everything on sale is well stocked.</p> : (
            <table className="table panel"><thead><tr><th>Product</th><th className="num">Left</th></tr></thead>
              <tbody>{short.slice(0, 8).map((p) => <tr key={p.id}><td><Link className="link" href={`/products/${p.id}`}>{p.name}</Link></td><td className="num">{p.stock || <strong className="text-stop">Sold out</strong>}</td></tr>)}</tbody></table>
          )}
          {short.length > 0 && <p><Link className="link" href="/restock">Update quantities</Link></p>}
        </section>
      </div>
    </div>
  );
}

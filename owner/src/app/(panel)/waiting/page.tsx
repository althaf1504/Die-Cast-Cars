import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@shared/auto-refresh";
import { dateTime } from "@shared/format";
import { adminDb } from "@/lib/admin";
import { storeUrl } from "@/lib/store-url";
import { getWaiting } from "@/lib/waiting";
import { availableMessage, whatsappLink } from "@/lib/whatsapp";
import { Tell } from "./tell";

export const metadata: Metadata = { title: "Waiting list" };
const SHOWN = 100;

export default async function Waiting() {
  const db = await adminDb();
  const cars = await getWaiting();
  const ready = cars.filter((c) => c.ready), later = cars.filter((c) => !c.ready);
  const [people, told, settings] = await Promise.all([
    db.from("stock_alerts").select("id, phone, product_id, created_at").is("told_at", null).in("product_id", ready.map((c) => c.product_id)).order("created_at").limit(SHOWN),
    db.from("stock_alerts").select("id, phone, told_at, products(name)").not("told_at", "is", null).order("told_at", { ascending: false }).limit(30),
    db.from("store_settings").select("store_name").single(),
  ]);
  const failed = [people, told, settings].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const car = new Map(ready.map((c) => [c.product_id, c]));
  const total = ready.reduce((sum, c) => sum + c.people, 0);
  return (
    <div className="grid gap-8">
      <AutoRefresh seconds={60} />
      <div className="grid gap-2">
        <h1>Waiting list</h1>
        <p className="max-w-prose">People leave a WhatsApp number on a car that is sold out or has not dropped yet. Once it can be bought, they appear here for you to message.</p>
      </div>
      <section className="grid gap-3">
        <h2>Tell now: {total}</h2>
        {!people.data!.length ? <p>Nobody is waiting for a car that can be bought.</p> : (
          <div className="panel overflow-x-auto p-0!"><table className="table">
            <thead><tr><th>Car and person</th><th><span className="sr-only">Message</span></th></tr></thead>
            <tbody>{people.data!.map((a) => {
              const c = car.get(a.product_id)!;
              return (
                <tr key={a.id}>
                  <td><strong>{c.name}</strong> <span className="hint">{c.stock} in stock</span><br />{a.phone}<br /><span className="hint">Asked {dateTime(a.created_at)}</span></td>
                  <td><Tell id={a.id} link={whatsappLink(a.phone, availableMessage(c.name!, storeUrl(`/product/${c.slug}`), settings.data!.store_name))} /></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
        {total > SHOWN && <p className="hint">Showing the {SHOWN} who asked first.</p>}
      </section>
      <section className="grid gap-3">
        <h2>Most wanted</h2>
        {!later.length ? <p>Nobody is waiting for a sold-out car or a drop.</p> : (
          <div className="panel overflow-x-auto p-0!"><table className="table">
            <thead><tr><th>Car</th><th className="num">People waiting</th></tr></thead>
            <tbody>{later.map((c) => <tr key={c.product_id}><td><Link className="link" href={`/products/${c.product_id}`}>{c.name}</Link></td><td className="num">{c.people}</td></tr>)}</tbody>
          </table></div>
        )}
      </section>
      {told.data!.length > 0 && (
        <details className="panel"><summary className="font-bold">Told recently</summary>
          <p className="hint mt-2">Numbers are deleted 30 days after you tell someone.</p>
          <table className="table mt-2"><tbody>{told.data!.map((a) => <tr key={a.id}><td>{a.phone}<br /><span className="hint">{a.products.name}, {dateTime(a.told_at!)}</span></td><td><Tell id={a.id} link={null} /></td></tr>)}</tbody></table>
        </details>
      )}
    </div>
  );
}

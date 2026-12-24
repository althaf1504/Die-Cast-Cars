import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@shared/action-form";
import { Totals } from "@shared/summary";
import { dateTime, money, PAYMENT, STATUS } from "@shared/format";
import { adminDb } from "@/lib/admin";
import { storeUrl } from "@/lib/store-url";
import { whatsappMessage } from "@/lib/whatsapp";
import { addOrderEvent, markRefunded, saveOrderNote, updateOrder } from "@/app/actions";
import { WhatsApp } from "./whatsapp";

export const metadata: Metadata = { title: "Order" };

const NEXT: Record<string, { status: string; label: string }[]> = {
  confirmed: [{ status: "processing", label: "Start packing" }],
  shipped: [{ status: "out_for_delivery", label: "Mark out for delivery" }, { status: "delivered", label: "Mark delivered" }],
  out_for_delivery: [{ status: "delivered", label: "Mark delivered" }],
};

export default async function OrderAdmin({ params }: PageProps<"/orders/[id]">) {
  const db = await adminDb();
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  const { data: o, error } = await db.from("orders").select("*, order_items(*), order_events(*), payments(*), order_emails(*)").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!o) notFound();
  const { data: settings } = await db.from("store_settings").select("store_name").single();
  const orderPage = storeUrl(`/order/${o.access_token}`);
  const canShip = ["confirmed", "processing"].includes(o.status);
  const canCancel = canShip || o.status === "pending_payment";
  const canReturn = ["shipped", "out_for_delivery", "delivered"].includes(o.status);
  const waiting = o.order_items.reduce((sum, i) => sum + (i.sourced_at ? 0 : i.to_source), 0);
  const events = [...o.order_events].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);

  return (
    <div className="grid gap-8">
      <header className="grid gap-1">
        <Link href="/orders" className="link w-fit">All orders</Link>
        <h1>{o.number}</h1>
        <p><strong>{STATUS[o.status]}</strong>, {PAYMENT[o.payment_status].toLowerCase()}, placed {dateTime(o.created_at)}. <a href={orderPage} target="_blank" className="link">See what the customer sees</a></p>
      </header>
      <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="grid content-start gap-8">
          {o.payment_status === "refund_due" && (
            <section className="panel grid gap-3 border-l-8 border-stop">
              <h2>Refund {money(o.total ?? 0)}</h2>
              <p>Send the refund from your <a className="link" href="https://dashboard.razorpay.com/app/payments" target="_blank" rel="noreferrer">Razorpay dashboard</a>{o.payments?.provider_payment_id && <>, payment <strong>{o.payments.provider_payment_id}</strong></>}. Then mark it here so the customer is told.</p>
              <ActionForm action={markRefunded.bind(null, o.id)} submit="Mark refund as sent" confirm="Only do this after sending the money in Razorpay. This button does not move any money." />
            </section>
          )}
          {o.gift && (
            <section className="panel grid gap-2 border-l-8 border-flame">
              <h2>This is a gift</h2>
              <p>Wrap it, and leave the bill and any price out of the parcel.</p>
              {o.gift_note ? <><p>Write this note:</p><blockquote className="whitespace-pre-line bg-paper p-3 text-lg">{o.gift_note}</blockquote></> : <p>The customer did not write a note.</p>}
            </section>
          )}
          {(NEXT[o.status] || canShip) && (
            <section className="panel grid gap-5">
              <h2>Next step</h2>
              {waiting > 0 && canShip && <p>{waiting} {waiting === 1 ? "unit is" : "units are"} still on your <Link href="/buying" className="link">buying list</Link>.</p>}
              {canShip && (
                <ActionForm action={updateOrder.bind(null, o.id, "shipped")} submit="Mark shipped">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="field">Courier<input name="courier" className="input" placeholder="Delhivery, Blue Dart" /></label>
                    <label className="field">Tracking number<input name="tracking_number" className="input" /></label>
                    <label className="field sm:col-span-2">Tracking link<input name="tracking_url" type="url" className="input" placeholder="https://" /></label>
                  </div>
                </ActionForm>
              )}
              <div className="flex flex-wrap gap-3">
                {(NEXT[o.status] ?? []).map((n) => <ActionForm key={n.status} action={updateOrder.bind(null, o.id, n.status)} submit={n.label} plain={canShip} className="contents" />)}
              </div>
            </section>
          )}
          <WhatsApp key={`${o.status}${o.tracking_number}`} phone={o.phone} agreed={o.whatsapp_ok} message={whatsappMessage(o, orderPage, settings?.store_name ?? "your store")} />
          <section className="grid gap-3">
            <h2>Items</h2>
            <div className="panel overflow-x-auto p-0!"><table className="table">
              <thead><tr><th>Item</th><th className="num">Quantity</th><th className="num">Each</th><th>From supplier</th></tr></thead>
              <tbody>{o.order_items.map((i) => (
                <tr key={i.id}><td><Link className="link" href={`/products/${i.product_id}`}>{i.name}</Link><br /><span className="hint">{i.sku}</span></td><td className="num">{i.quantity}</td><td className="num">{money(i.unit_price)}</td>
                  <td>{i.to_source ? `${i.to_source} ${i.sourced_at ? "bought" : "to buy"}` : "In stock"}</td></tr>
              ))}</tbody>
            </table></div>
          </section>
          <section className="grid gap-4">
            <h2>Updates the customer sees</h2>
            <ActionForm action={addOrderEvent.bind(null, o.id)} submit="Post update" done="Posted" resets>
              <label className="field">New update<input name="note" className="input" maxLength={300} placeholder="Reached the Bengaluru hub" required /></label>
            </ActionForm>
            {o.order_emails.length > 0 && <p className="hint">{[...o.order_emails].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((e) => `${e.kind === "shipped" ? "Shipped" : "Confirmation"} email ${e.sent_at ? `sent ${dateTime(e.sent_at)}` : e.error ? "failed" : "not sent"}`).join(". ")}.</p>}
            <ol className="grid gap-2">{events.map((e) => <li key={e.id} className="grid grid-cols-[8.5rem_1fr] gap-3"><time className="text-ink-soft">{dateTime(e.created_at)}</time><span>{e.status && <strong>{STATUS[e.status]}</strong>}{e.status && e.note && ": "}{e.note}</span></li>)}</ol>
          </section>
          {(canCancel || canReturn) && (
            <details className="panel">
              <summary className="font-bold">{canCancel ? "Cancel this order" : "Record a return"}</summary>
              <ActionForm danger className="mt-4 grid gap-4" action={updateOrder.bind(null, o.id, canCancel ? "cancelled" : "returned")}
                submit={canCancel ? "Cancel order" : "Mark returned"}
                confirm={canCancel ? `This cancels the order and puts its stock back.${o.payment_status === "paid" ? " You will then need to refund the customer." : ""} It cannot be undone.` : "The order will show as returned and a refund will be due. It cannot be undone."}>
                <label className="field">Reason, shown to the customer<input name="note" className="input" maxLength={300} /></label>
                {canReturn && <label className="flex items-center gap-2"><input type="checkbox" name="restock" className="size-4 accent-volt" />The items can be sold again, so add them to stock</label>}
              </ActionForm>
            </details>
          )}
        </div>
        <aside className="grid content-start gap-6">
          <div className="panel"><Totals t={{ ...o, total: o.total ?? 0 }} /></div>
          <address className="panel not-italic"><strong>{o.customer_name}</strong><br />{o.address_line1}<br />{o.address_line2 && <>{o.address_line2}<br /></>}{o.city}, {o.state} {o.postal_code}<br /><a className="link" href={`tel:${o.phone}`}>{o.phone}</a><br /><a className="link break-all" href={`mailto:${o.email}?subject=Order ${o.number}`}>{o.email}</a></address>
          {o.tracking_number && <p className="panel">{o.courier} <strong>{o.tracking_number}</strong> {o.tracking_url && <a className="link" href={o.tracking_url} target="_blank" rel="noreferrer">Open tracking</a>}</p>}
          <ActionForm action={saveOrderNote.bind(null, o.id)} submit="Save note" plain><label className="field">Private note<textarea name="admin_note" className="input" defaultValue={o.admin_note} /><small>Only you see this.</small></label></ActionForm>
        </aside>
      </div>
    </div>
  );
}

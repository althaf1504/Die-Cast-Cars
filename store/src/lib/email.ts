import "server-only";
import { arrival, money } from "@shared/format";
import { getSettings } from "./catalog";
import { storeAddress } from "./address";
import { secretDb } from "./supabase/secret";
import type { OrderView } from "./types";

/* Order emails through Resend (resend.com). Off until RESEND_API_KEY and EMAIL_FROM are set. The database keeps the
   list of what to send, so an email that fails is tried again the next time this runs. */

const API = process.env.RESEND_API_URL ?? "https://api.resend.com";
type Waiting = { order_id: number; kind: "confirmed" | "shipped"; order: OrderView };

const safe = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function write({ kind, order: o }: Waiting, storeName: string) {
  const link = storeAddress(`/order/${o.token}`), first = o.customer_name.split(" ")[0];
  const confirmed = kind === "confirmed";
  const subject = confirmed ? `Your order ${o.number} is confirmed` : `Your order ${o.number} is on its way`;
  const news = confirmed
    ? [`Thank you, ${first}! We have your payment and will pack your order next.`, `Expected ${arrival(o.min_days, o.max_days, o.created_at)}.`]
    : [`Good news, ${first}: your parcel is with ${o.courier || "our courier"}.`, ...(o.tracking_number ? [`Tracking number: ${o.tracking_number}`] : [])];
  const rows: [string, string][] = [
    ...o.items.map((i): [string, string] => [`${i.quantity} × ${i.name}`, money(i.unit_price * i.quantity)]),
    ...(o.set_discount ? [["Full set discount", `−${money(o.set_discount)}`] as [string, string]] : []),
    ...(o.discount ? [[`Coupon ${o.coupon_code}`, `−${money(o.discount)}`] as [string, string]] : []),
    [o.delivery_name, o.delivery_fee ? money(o.delivery_fee) : "Free"],
    ...(o.gift ? [["Gift wrapping", o.gift_fee ? money(o.gift_fee) : "Free"] as [string, string]] : []),
    ["Total", money(o.total)],
  ];
  const address = [o.customer_name, o.address_line1, o.address_line2, `${o.city}, ${o.state} ${o.postal_code}`].filter(Boolean);
  const text = [subject, "", ...news, "", `Follow it here: ${link}`, "", ...rows.map(([k, v]) => `${k}: ${v}`), "", "Delivering to", ...address, "", storeName].join("\n");
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#eef0fa;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#14123a">
<div style="max-width:560px;margin:auto;background:#fff;border-radius:14px;overflow:hidden">
<p style="margin:0;background:#14123a;color:#fff;padding:16px 24px;font-weight:bold;font-style:italic;font-size:20px">${safe(storeName)}</p>
<div style="padding:24px"><h1 style="margin:0 0 12px;font-size:26px;line-height:1.2">${safe(subject)}</h1>
${news.map((line) => `<p style="margin:0 0 8px">${safe(line)}</p>`).join("")}
<p style="margin:20px 0"><a href="${link}" style="display:inline-block;background:#ffd400;color:#14123a;font-weight:bold;text-decoration:none;padding:12px 20px;border-radius:8px">Follow your order</a></p>
<table style="width:100%;border-collapse:collapse">${rows.map(([k, v], i) => `<tr${i === rows.length - 1 ? ' style="font-weight:bold"' : ""}><td style="padding:6px 0;border-top:1px solid #dcdff0">${safe(k)}</td><td style="padding:6px 0 6px 12px;border-top:1px solid #dcdff0;text-align:right;white-space:nowrap">${safe(v)}</td></tr>`).join("")}</table>
<p style="margin:20px 0 0"><strong>Delivering to</strong><br>${address.map(safe).join("<br>")}</p></div></div></body></html>`;
  return { subject, text, html };
}

/** Sends every order email that is waiting. Never throws: an order must not fail because of its email. */
export async function sendOrderEmails() {
  const { RESEND_API_KEY: key, EMAIL_FROM: from, SUPABASE_SECRET_KEY: secret } = process.env;
  if (!key || !from || !secret) return;
  try {
    const db = secretDb(), { store_name, support_email } = await getSettings();
    const { data, error } = await db.rpc("claim_emails");
    if (error) throw new Error(error.message);
    for (const waiting of (data ?? []) as unknown as Waiting[]) {
      let problem = "";
      try {
        const response = await fetch(`${API}/emails`, {
          method: "POST",
          // If an answer gets lost, the same key stops Resend from sending a second copy.
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `${waiting.order.number}-${waiting.kind}` },
          body: JSON.stringify({ from, to: waiting.order.email, ...(support_email && { reply_to: support_email }), ...write(waiting, store_name) }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) problem = `${response.status} ${(await response.text()).slice(0, 250)}`;
      } catch (e) {
        problem = String(e);
      }
      if (problem) console.error("order email", waiting.order.number, waiting.kind, problem);
      const saved = await db.rpc("finish_email", { p_order_id: waiting.order_id, p_kind: waiting.kind, p_error: problem });
      if (saved.error) console.error("order email", saved.error);
    }
  } catch (e) {
    console.error("order emails", e);
  }
}

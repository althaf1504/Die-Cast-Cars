import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@shared/action-form";
import { AutoRefresh } from "@shared/auto-refresh";
import { Confetti } from "@/components/confetti";
import { Photo } from "@shared/photo";
import { Stars } from "@shared/stars";
import { Totals } from "@shared/summary";
import { arrival, date, dateTime, money, STATUS } from "@shared/format";
import { publicDb } from "@/lib/supabase/public";
import { sessionDb } from "@shared/supabase/session";
import type { OrderView } from "@/lib/types";
import { claimOrder } from "../../account/actions";
import { PayButton } from "./pay-button";
import { ReviewForm } from "./review-form";

export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false } };

const STEPS = ["confirmed", "processing", "shipped", "out_for_delivery", "delivered"];

export default async function OrderPage({ params }: PageProps<"/order/[token]">) {
  const { token } = await params;
  if (!z.uuid().safeParse(token).success) notFound();
  const { data, error } = await publicDb().rpc("get_order", { p_token: token });
  if (error) throw new Error(error.message);
  if (!data) notFound();
  const o = data as unknown as OrderView;
  const { data: { user } } = await (await sessionDb()).auth.getUser();
  const step = STEPS.indexOf(o.status);
  const finished = ["delivered", "cancelled", "returned"].includes(o.status);
  const headline: Record<string, string> = {
    pending_payment: "Your order is waiting for payment",
    confirmed: "Your order is confirmed",
    processing: "Your order is being packed",
    shipped: "Your order is on its way",
    out_for_delivery: "Your order arrives today",
    delivered: "Your order was delivered",
    cancelled: "This order was cancelled",
    returned: "This order was returned",
  };

  return (
    <div className="grid gap-10">
      {!finished && <AutoRefresh seconds={o.status === "pending_payment" ? 10 : 60} />}
      <header className="grid gap-3">
        {o.status === "confirmed" && <Confetti token={o.token} />}
        <h1 className="shout text-[clamp(2.2rem,1.5rem+2.8vw,3.75rem)]!">{headline[o.status]}</h1>
        <p>
          Order <strong>{o.number}</strong>, placed {date(o.created_at)}.
          {o.payment_status === "refund_due" && " Your refund is being arranged."}
          {o.payment_status === "refunded" && " Your refund has been sent."}
        </p>
        {["confirmed", "processing", "shipped"].includes(o.status) && <p className="text-lg">Expected <strong>{arrival(o.min_days, o.max_days, o.created_at)}</strong></p>}
        {o.status === "pending_payment" && <PayButton token={o.token} total={o.total} />}
        {!finished && o.status !== "pending_payment" && (
          <p className="max-w-prose">Bookmark this page to follow your order. You can also find it under <Link href="/track" className="link">Track order</Link> with your order number and email.</p>
        )}
        {!o.saved && (user
          ? <ActionForm action={claimOrder.bind(null, o.token)} submit="Save this order to my account" plain className="w-fit" />
          : <p><Link href={`/login?next=/order/${o.token}`} className="link">Sign in or create an account</Link> to keep this order with your details.</p>)}
      </header>

      {step >= 0 && (
        <div className="grid gap-3 overflow-hidden rounded-[14px] bg-[#dfe6ff] px-4 pb-5 pt-8 sm:px-8">
          <div aria-hidden className="relative mr-20 h-20 sm:mr-32">
            <div className="absolute inset-x-0 bottom-0 -mr-20 h-4 rounded-full border-b-4 border-[#b93400] bg-flame sm:-mr-32" />
            <div className="roll-in absolute bottom-3.5 h-16 w-20 sm:w-32" style={{ left: `${(step / (STEPS.length - 1)) * 100}%` }}><Photo src="/art/gt-side.webp" alt="" sizes="128px" className="object-contain object-bottom" /></div>
          </div>
          <ol className="grid gap-1 sm:grid-cols-5" aria-label="Delivery progress">
            {STEPS.map((s, i) => (
              <li key={s} aria-current={i === step ? "step" : undefined} className={`sm:last:text-right sm:[&:not(:first-child):not(:last-child)]:text-center ${i === step ? "text-lg font-extrabold" : i < step ? "font-bold" : "text-ink-soft"}`}>
                {STATUS[s]}<span className="sr-only">{i < step ? " (done)" : i > step ? " (not yet)" : ""}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {(o.tracking_number || o.courier) && (
        <p className="panel">
          Sent with {o.courier || "our courier"}{o.tracking_number && <>, tracking number <strong>{o.tracking_number}</strong></>}.{" "}
          {o.tracking_url && <a href={o.tracking_url} className="link" target="_blank" rel="noreferrer">Track it on the courier’s site</a>}
        </p>
      )}

      <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div className="grid content-start gap-8">
          <section className="grid gap-4">
            <h2>Items</h2>
            <ul className="grid gap-px overflow-hidden rounded-[10px] bg-line">
              {o.items.map((i) => (
                <li key={i.id} className="grid gap-4 bg-white p-4">
                  <div className="flex gap-4">
                    <div className="relative h-20 w-28 shrink-0"><Photo src={i.image_url} alt="" sizes="112px" className="object-contain text-xs" /></div>
                    <div><Link href={`/product/${i.slug}`} className="font-bold hover:underline">{i.name}</Link><p className="tabular-nums">{i.quantity} × {money(i.unit_price)}</p></div>
                  </div>
                  {i.review ? (
                    <p className="flex flex-wrap items-center gap-2">Your review: <Stars value={i.review.rating} /> {i.review.title}</p>
                  ) : (
                    o.status === "delivered" && <ReviewForm token={o.token} itemId={i.id} item={i.name} name={o.customer_name.split(" ")[0]} />
                  )}
                </li>
              ))}
            </ul>
          </section>
          <section className="grid gap-4">
            <h2>Updates</h2>
            <ol className="grid gap-3">
              {[...o.events].reverse().map((e, i) => (
                <li key={i} className="grid grid-cols-[8.5rem_1fr] gap-3">
                  <time dateTime={e.at} className="text-ink-soft">{dateTime(e.at)}</time>
                  <span>{e.status && <strong>{STATUS[e.status]}</strong>}{e.status && e.note && ": "}{e.note}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
        <aside className="panel grid content-start gap-5 self-start">
          <Totals t={o} />
          <address className="not-italic">
            <strong>Delivering to</strong><br />{o.customer_name}<br />{o.address_line1}<br />{o.address_line2 && <>{o.address_line2}<br /></>}
            {o.city}, {o.state} {o.postal_code}<br />{o.phone}
          </address>
        </aside>
      </div>
    </div>
  );
}

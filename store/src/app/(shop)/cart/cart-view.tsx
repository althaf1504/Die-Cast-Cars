"use client";
import Link from "next/link";
import { useState } from "react";
import { Photo } from "@shared/photo";
import { Totals } from "@shared/summary";
import { Offer } from "@/components/offer";
import { SetNote } from "@/components/set-offer";
import { FreeDelivery } from "@/components/free-delivery";
import { useQuote } from "@/components/use-quote";
import { MAX_EACH, setCoupon, setQuantity, useCart, useReady } from "@/lib/cart";
import { money } from "@shared/format";
import type { TruckOffer } from "@/lib/types";

export function CartView({ offer }: { offer: TruckOffer | null }) {
  const ready = useReady();
  const { items, coupon } = useCart();
  const { quote, error, loading } = useQuote();
  const [code, setCode] = useState("");
  if (!ready) return <h1 className="shout">Your cart</h1>;
  if (!items.length) {
    return (
      <div className="grid justify-items-center gap-5 py-10 text-center">
        <div className="relative h-36 w-full max-w-sm"><Photo src="/art/toy-side.webp" alt="" sizes="24rem" className="roll-in object-contain" /></div>
        <h1 className="shout">Your cart is empty</h1>
        <Link href="/shop" className="btn">See every model</Link>
      </div>
    );
  }
  const livePrice = new Map(quote?.items.map((i) => [i.product_id, i.unit_price]));
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <div className="grid content-start gap-5">
        <h1 className="shout">Your cart</h1>
        <ul className="grid gap-px overflow-hidden rounded-[10px] bg-line">
          {items.map((i) => (
            <li key={i.id} className="flex gap-4 bg-white p-4">
              <div className="relative h-20 w-28 shrink-0"><Photo src={i.image} alt="" sizes="112px" className="object-contain text-xs" /></div>
              <div className="grid grow content-between gap-2">
                <div className="flex flex-wrap justify-between gap-x-4">
                  <Link href={`/product/${i.slug}`} className="font-bold hover:underline">{i.name}</Link>
                  <span className="tabular-nums">{money((livePrice.get(i.id) ?? i.price) * i.quantity)}</span>
                </div>
                <div className="flex items-center gap-4">
                  <select aria-label={`Quantity of ${i.name}`} className="input w-20!" value={i.quantity} onChange={(e) => setQuantity(i.id, Number(e.target.value))}>
                    {Array.from({ length: MAX_EACH }, (_, n) => <option key={n + 1}>{n + 1}</option>)}
                  </select>
                  <button className="link" onClick={() => setQuantity(i.id, 0)} aria-label={`Remove ${i.name}`}>Remove</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <aside className="panel grid content-start gap-4" aria-label="Order total">
        <h2>Total</h2>
        {coupon ? (
          <p className="flex justify-between gap-3"><span>Coupon <strong>{coupon}</strong></span><button className="link" onClick={() => setCoupon("")}>Remove coupon</button></p>
        ) : (
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); setCoupon(code.trim().toUpperCase()); setCode(""); }}>
            <label className="field grow">Coupon code<input className="input uppercase" value={code} onChange={(e) => setCode(e.target.value)} required maxLength={30} /></label>
            <button className="btn btn-plain">Apply</button>
          </form>
        )}
        {offer && !coupon && <Offer offer={offer} />}
        <div aria-live="polite" className="grid gap-4">
          {loading && <p>Working out the total…</p>}
          {error && <p className="error">{error}</p>}
          {quote && <><SetNote quote={quote} /><FreeDelivery quote={quote} /><Totals t={quote} /></>}
        </div>
        {quote ? <Link href="/checkout" className="btn">Check out</Link> : <button className="btn" disabled>Check out</button>}
      </aside>
    </div>
  );
}

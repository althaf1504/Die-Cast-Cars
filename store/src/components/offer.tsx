"use client";
import { money, offerText } from "@shared/format";
import { setCoupon, useCart, useReady } from "@/lib/cart";
import type { TruckOffer } from "@/lib/types";

/** The offer the tow truck carries, for anyone who could not read it as it drove past. */
export function Offer({ offer: o }: { offer: TruckOffer }) {
  const ready = useReady(), { coupon } = useCart();
  const used = ready && coupon === o.code;
  const limits = [o.min_subtotal && `on orders of ${money(o.min_subtotal)} or more`, o.max_discount && `up to ${money(o.max_discount)}`].filter(Boolean).join(", ");
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[10px] bg-sun px-4 py-3">
      <span className="grow"><strong>{offerText(o)}</strong> with {o.code}{limits && `, ${limits}`}</span>
      <span role="status">{used ? <strong>Added to your cart</strong> : <button className="font-bold underline underline-offset-4" onClick={() => setCoupon(o.code)}>Use it</button>}</span>
    </p>
  );
}

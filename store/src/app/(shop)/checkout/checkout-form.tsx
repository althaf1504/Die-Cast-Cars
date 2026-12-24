"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { placeOrder, type CheckoutResult } from "@/app/actions";
import { AddressFields } from "@/components/address-fields";
import { CELEBRATE } from "@/components/confetti";
import { Totals } from "@shared/summary";
import { useQuote } from "@/components/use-quote";
import { clearCart, useCart, useReady } from "@/lib/cart";
import type { Tables } from "@shared/database.types";
import { arrival, money } from "@shared/format";
import { isPin, savePin, usePin } from "@/lib/pin";
import { pay } from "@/lib/payments/browser";

export function CheckoutForm({ shopper, methods, hasTerms, giftPrice }: {
  shopper: { email: string; name: string; phone: string; whatsapp_ok: boolean; addresses: Tables<"addresses">[] } | null;
  methods: Tables<"delivery_methods">[]; hasTerms: boolean; giftPrice: number | null;
}) {
  const router = useRouter();
  const ready = useReady();
  const { items } = useCart();
  const [delivery, setDelivery] = useState(methods[0]?.id);
  const [result, setResult] = useState<CheckoutResult>({});
  const [chosen, setChosen] = useState(shopper?.addresses[0] ?? null);
  const saved = usePin();
  const [typedPin, setTypedPin] = useState<string | null>(null);
  const pin = typedPin ?? chosen?.postal_code ?? saved;
  const [gift, setGift] = useState(false);
  const { basket, quote, error, refresh } = useQuote(delivery, isPin(pin) ? pin : undefined, gift);
  const [busy, setBusy] = useState(false);
  const orderKey = useRef("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!quote || busy) return;
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form)) as Record<string, string>;
    setBusy(true);
    orderKey.current ||= crypto.randomUUID();
    const placed = await placeOrder({ ...basket, idempotency_key: orderKey.current, expected_total: quote.total }, values)
      .catch((): CheckoutResult => ({ error: "The store could not be reached. Check your connection and try again." }));
    if (!placed.token) {
      setResult(placed);
      setBusy(false);
      const first = Object.keys(placed.fields ?? {})[0];
      if (first) (form.elements.namedItem(first) as HTMLElement | null)?.focus();
      else refresh();
      return;
    }
    try { sessionStorage.setItem(CELEBRATE, placed.token); } catch {}
    if (placed.total) await pay(placed.token); // the order page explains anything that went wrong and lets them try again
    router.push(`/order/${placed.token}`);
    clearCart();
  }

  if (!ready) return <h1 className="shout">Checkout</h1>;
  if (!items.length && !busy) {
    return <div className="grid justify-items-start gap-4"><h1 className="shout">Your cart is empty</h1><Link href="/shop" className="btn">See every model</Link></div>;
  }

  const readPin = ({ target }: React.FormEvent<HTMLFormElement>) => {
    if (!(target instanceof HTMLInputElement) || target.name !== "postal_code") return;
    const typed = target.value.trim();
    setTypedPin(typed);
    if (isPin(typed)) savePin(typed);
  };

  return (
    <form onSubmit={submit} onChange={readPin} className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <div className="grid content-start gap-8">
        <h1 className="shout">Checkout</h1>
        {!shopper && <p className="panel">Have an account? <Link href="/login?next=/checkout" className="link font-bold">Sign in</Link> to use your saved address and keep this order in your garage. You can also carry on without one.</p>}
        {!!shopper?.addresses.length && (
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-3 text-xl font-extrabold">Where should it go?</legend>
            {[...shopper.addresses, null].map((a) => (
              <label key={a?.id ?? "new"} className="panel flex items-start gap-3 transition-transform duration-200 has-checked:-translate-y-1 has-checked:outline-3 has-checked:outline-volt">
                <input type="radio" name="saved" checked={chosen?.id === a?.id} onChange={() => { setChosen(a); setTypedPin(null); setResult({}); }} className="mt-1 size-4 accent-volt" />
                {a ? <span><strong>{a.label || a.name}</strong><br /><span className="hint">{a.address_line1}, {a.city} {a.postal_code}</span></span> : <strong>A new address</strong>}
              </label>
            ))}
          </fieldset>
        )}
        <fieldset key={chosen?.id ?? "new"} className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-xl font-extrabold">{chosen ? "Check the details" : "Where should it go?"}</legend>
          <AddressFields values={chosen ?? { name: shopper?.name, phone: shopper?.phone, postal_code: saved }} errors={result.fields}>
            <label className="field">
              Email
              <input name="email" type="email" autoComplete="email" className="input" required defaultValue={shopper?.email} aria-invalid={!!result.fields?.email} />
              {result.fields?.email && <span className="error">{result.fields.email}</span>}
            </label>
          </AddressFields>
          {shopper && !chosen && shopper.addresses.length < 10 && <label className="flex items-start gap-3 sm:col-span-2"><input type="checkbox" name="save_address" defaultChecked className="mt-1 size-5 accent-volt" />Save this address for next time</label>}
          <label className="flex items-start gap-3 sm:col-span-2"><input type="checkbox" name="whatsapp_ok" defaultChecked={shopper?.whatsapp_ok} className="mt-1 size-5 accent-volt" />Send my order updates on WhatsApp</label>
        </fieldset>
        <fieldset className="grid gap-2">
          <legend className="mb-3 text-xl font-extrabold">Delivery</legend>
          {methods.map((m) => (
            <label key={m.id} className="panel flex items-start gap-3 has-checked:outline-3 has-checked:outline-volt">
              <input type="radio" name="delivery" checked={delivery === m.id} onChange={() => setDelivery(m.id)} className="mt-1 size-4 accent-volt" />
              <span className="grow"><strong>{m.name}</strong><br /><span className="hint">{!m.by_pin ? `${m.min_days} to ${m.max_days} days` : !isPin(pin) ? "Type your PIN code to see the date" : delivery !== m.id ? "The date depends on your PIN code" : quote ? `Arrives ${arrival(quote.min_days, quote.max_days)}` : "Working out the date…"}{m.description && `. ${m.description}`}</span></span>
              <span className="text-right">{m.price ? money(m.price) : "Free"}{!!m.price && m.free_above && <><br /><span className="hint">Free from {money(m.free_above)}</span></>}</span>
            </label>
          ))}
        </fieldset>
        {giftPrice !== null && (
          <fieldset className="grid gap-3">
            <legend className="mb-3 text-xl font-extrabold">Is it a gift?</legend>
            <label className="panel flex items-start gap-3 has-checked:outline-3 has-checked:outline-volt">
              <input type="checkbox" checked={gift} onChange={(e) => setGift(e.target.checked)} className="mt-1 size-5 accent-volt" />
              <span className="grow"><strong>Gift wrap this order</strong><br /><span className="hint">We wrap it, add your note and leave the price out of the parcel.</span></span>
              <span>{giftPrice ? money(giftPrice) : "Free"}</span>
            </label>
            {gift && <label className="field">Your note<textarea name="gift_note" className="input" maxLength={300} rows={3} placeholder="Happy birthday, Kabir!" aria-invalid={!!result.fields?.gift_note} /><small>Blank means no note.</small>{result.fields?.gift_note && <span className="error">{result.fields.gift_note}</span>}</label>}
          </fieldset>
        )}
      </div>
      <aside className="panel grid content-start gap-4 self-start lg:sticky lg:top-28" aria-label="Order total">
        <h2>Your order</h2>
        <ul className="grid gap-1">{items.map((i) => <li key={i.id}>{i.quantity} × {i.name}</li>)}</ul>
        <div aria-live="polite" className="grid gap-3">
          {quote?.coupon_unused && <p>Your full set saves more than {quote.coupon_unused}, so the set discount counts instead.</p>}
          {quote && <Totals t={quote} />}
          {error && <p className="error">{error} <Link href="/cart" className="link">Change your cart</Link></p>}
          {result.error && <p className="error">{result.error}</p>}
        </div>
        <button className="btn" disabled={!quote || busy}>{busy ? "Opening payment…" : quote ? (quote.total ? `Pay ${money(quote.total)}` : "Place order") : "Working out the total…"}</button>
        <p className="hint">Pay by UPI, card or net banking through Razorpay.{hasTerms && <> By paying you accept the <Link href="/policies/terms" className="link">terms of sale</Link>.</>}</p>
      </aside>
    </form>
  );
}

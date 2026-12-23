"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { placeOrder, type CheckoutResult } from "@/app/actions";
import { Totals } from "@/components/summary";
import { useQuote } from "@/components/use-quote";
import { clearCart, useCart, useReady } from "@/lib/cart";
import type { Tables } from "@/lib/database.types";
import { money } from "@/lib/format";
import { STATES } from "@/lib/india";
import { pay } from "@/lib/payments/browser";

export function CheckoutForm({ methods, hasTerms }: { methods: Tables<"delivery_methods">[]; hasTerms: boolean }) {
  const router = useRouter();
  const ready = useReady();
  const { items } = useCart();
  const [delivery, setDelivery] = useState(methods[0]?.id);
  const { basket, quote, error, refresh } = useQuote(delivery);
  const [result, setResult] = useState<CheckoutResult>({});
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
    await pay(placed.token); // the order page explains anything that went wrong and lets them try again
    router.push(`/order/${placed.token}`);
    clearCart();
  }

  if (!ready) return <h1>Checkout</h1>;
  if (!items.length && !busy) {
    return <div className="grid justify-items-start gap-4"><h1>Your cart is empty</h1><Link href="/shop" className="btn">See every model</Link></div>;
  }

  const field = (name: keyof NonNullable<CheckoutResult["fields"]>, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, wide = false) => {
    const problem = result.fields?.[name];
    return (
      <label className={`field ${wide ? "sm:col-span-2" : ""}`}>
        {label}
        <input name={name} className="input" required aria-invalid={!!problem} aria-describedby={problem && `${name}-error`} {...props} />
        {problem && <span id={`${name}-error`} className="error">{problem}</span>}
      </label>
    );
  };

  return (
    <form onSubmit={submit} className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <div className="grid content-start gap-8">
        <h1>Checkout</h1>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-xl font-extrabold">Where should it go?</legend>
          {field("name", "Full name", { autoComplete: "name" }, true)}
          {field("email", "Email", { type: "email", autoComplete: "email" })}
          {field("phone", "Mobile number", { type: "tel", autoComplete: "tel", inputMode: "tel" })}
          {field("address_line1", "House number and street", { autoComplete: "address-line1" }, true)}
          {field("address_line2", "Area or landmark (optional)", { autoComplete: "address-line2", required: false }, true)}
          {field("postal_code", "PIN code", { autoComplete: "postal-code", inputMode: "numeric", maxLength: 6 })}
          {field("city", "City", { autoComplete: "address-level2" })}
          <label className="field sm:col-span-2">
            State
            <select name="state" required className="input" autoComplete="address-level1" defaultValue="">
              <option value="" disabled>Choose your state</option>
              {STATES.map((s) => <option key={s}>{s}</option>)}
            </select>
            {result.fields?.state && <span className="error">{result.fields.state}</span>}
          </label>
        </fieldset>
        <fieldset className="grid gap-2">
          <legend className="mb-3 text-xl font-extrabold">Delivery</legend>
          {methods.map((m) => (
            <label key={m.id} className="panel flex items-start gap-3 has-checked:outline-3 has-checked:outline-enamel">
              <input type="radio" name="delivery" checked={delivery === m.id} onChange={() => setDelivery(m.id)} className="mt-1 size-4 accent-enamel" />
              <span className="grow"><strong>{m.name}</strong><br /><span className="hint">{m.min_days} to {m.max_days} days{m.description && `. ${m.description}`}</span></span>
              <span className="text-right">{m.price ? money(m.price) : "Free"}{!!m.price && m.free_above && <><br /><span className="hint">Free above {money(m.free_above)}</span></>}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <aside className="panel grid content-start gap-4 self-start lg:sticky lg:top-4" aria-label="Order total">
        <h2>Your order</h2>
        <ul className="grid gap-1">{items.map((i) => <li key={i.id}>{i.quantity} × {i.name}</li>)}</ul>
        <div aria-live="polite" className="grid gap-3">
          {quote && <Totals t={quote} />}
          {error && <p className="error">{error} <Link href="/cart" className="link">Change your cart</Link></p>}
          {result.error && <p className="error">{result.error}</p>}
        </div>
        <button className="btn" disabled={!quote || busy}>{busy ? "Opening payment…" : quote ? `Pay ${money(quote.total)}` : "Working out the total…"}</button>
        <p className="hint">Pay by UPI, card or net banking through Razorpay.{hasTerms && <> By paying you accept the <Link href="/policies/terms" className="link">terms of sale</Link>.</>}</p>
      </aside>
    </form>
  );
}

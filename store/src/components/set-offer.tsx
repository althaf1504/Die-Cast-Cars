"use client";
import Link from "next/link";
import { money, setSaving } from "@shared/format";
import { Photo } from "@shared/photo";
import { addToCart, useCart, type CartItem } from "@/lib/cart";
import type { CarSet, Quote } from "@/lib/types";

type Car = Omit<CartItem, "quantity"> & { plain: boolean };

/** On a product page: the whole series, with one button for the cars that are not in the cart yet. */
export function SetOffer({ series, cars, percent }: { series: string; cars: Car[]; percent: number }) {
  const { items } = useCart();
  const inCart = new Set(items.map((i) => i.id)), missing = cars.filter((c) => !inCart.has(c.id));
  const whole = cars.reduce((sum, c) => sum + c.price, 0), saving = setSaving(whole, percent);
  if (!saving) return null;
  return (
    <section className="grid gap-6 rounded-[20px] bg-[#dfe6ff] p-5 sm:p-8" aria-label={`The ${series} set`}>
      <div className="grid gap-1">
        <h2 className="shout text-3xl! sm:text-4xl!">Complete the set</h2>
        <p className="text-lg">All {cars.length} {series} together save you <strong>{money(saving)}</strong>.</p>
      </div>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {cars.map((c) => (
          <li key={c.id} className="group relative grid content-start gap-2">
            <div className="relative aspect-[5/4] overflow-hidden rounded-[14px] bg-white">
              <Photo src={c.image} alt="" sizes="(min-width: 1024px) 18vw, 45vw" className={c.image ? (c.plain ? "object-contain p-[6%]" : "object-cover") : "h-full"} />
              {inCart.has(c.id) && <span className="flag absolute right-2 top-2">In your cart</span>}
            </div>
            <p className="leading-snug"><Link href={`/product/${c.slug}`} className="font-bold after:absolute after:inset-0 hover:underline">{c.name}</Link><br />{money(c.price)}</p>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {missing.length > 0
          ? <button className="btn" onClick={() => missing.forEach(({ id, slug, name, image, price }) => addToCart({ id, slug, name, image, price }, 1))}>{missing.length === cars.length ? `Add all ${cars.length} to cart` : `Add the other ${missing.length === 1 ? "one" : missing.length} to cart`}</button>
          : <p role="status"><strong>The whole set is in your cart.</strong> <Link href="/cart" className="link font-bold">Go to cart</Link></p>}
        <p><s className="text-ink-soft">{money(whole)}</s> <strong className="text-xl">{money(whole - saving)}</strong></p>
      </div>
    </section>
  );
}

/** Puts the cars a set still needs in the cart. */
export function AddMissing({ missing, className = "btn" }: { missing: CarSet["missing"]; className?: string }) {
  const { items } = useCart(), inCart = new Set(items.map((i) => i.id));
  if (missing.every((m) => inCart.has(m.product_id))) return <p role="status">In your cart. <Link href="/cart" className="link font-bold">Go to cart</Link></p>;
  return (
    <button className={className} onClick={() => missing.filter((m) => !inCart.has(m.product_id)).forEach((m) => addToCart({ id: m.product_id, slug: m.slug, name: m.name, image: m.image_url, price: m.unit_price }, 1))}>
      {missing.length === 1 ? "Add it" : `Add all ${missing.length}`}
    </button>
  );
}

/** In the cart: what a started set still needs, or why a coupon and a set discount are not both counted. */
export function SetNote({ quote: q }: { quote: Quote }) {
  const next = q.sets.find((s) => !s.complete && s.missing.length <= 6 && s.saving > 0);
  return (
    <>
      {q.coupon_unused && <p>Your full set saves more than {q.coupon_unused}, so the set discount counts instead. They cannot be added together.</p>}
      {q.coupon_code && q.sets.some((s) => s.complete && s.saving) && <p>{q.coupon_code} saves more than your full set discount, so the coupon counts instead. They cannot be added together.</p>}
      {next && (
        <div className="grid justify-items-start gap-2 border-l-8 border-flame pl-3">
          <p>Finish the <strong>{next.series}</strong> set and save <strong>{money(next.saving)}</strong>. {next.missing.length === 1 ? "You need" : "Still missing:"} {next.missing.map((m) => m.name).join("; ")}, {money(next.missing.reduce((sum, m) => sum + m.unit_price, 0))}.</p>
          <AddMissing missing={next.missing} className="btn btn-plain" />
        </div>
      )}
    </>
  );
}

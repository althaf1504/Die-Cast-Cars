"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { addToCart, MAX_EACH, type CartItem } from "@/lib/cart";

type Item = Omit<CartItem, "quantity">;

/** Drives the car's picture from where it is into the cart. Decoration only: the cart is already updated. */
function driveToCart(button: HTMLElement, image: string | null) {
  const cart = document.getElementById("cart-link");
  if (!cart || !image || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const from = ((button.closest(".card") ?? document).querySelector(".stage") ?? button).getBoundingClientRect();
  const to = cart.getBoundingClientRect();
  const size = Math.min(from.width, 260);
  const car = new Image();
  car.src = image;
  car.alt = "";
  car.style.cssText = `position:fixed;z-index:60;pointer-events:none;object-fit:contain;mix-blend-mode:multiply;width:${size}px;height:${size}px;left:${from.left + (from.width - size) / 2}px;top:${Math.max(from.top, 80) + (from.height - size) / 2}px`;
  document.body.append(car);
  const at = car.getBoundingClientRect();
  const x = to.left + to.width / 2 - at.left - size / 2, y = to.top + to.height / 2 - at.top - size / 2;
  car.animate([
    { transform: "none", opacity: 1 },
    { transform: "translate(-30px, 14px) rotate(4deg) scale(0.9)", opacity: 1, offset: 0.25 },
    { transform: `translate(${x * 0.7}px, ${y * 0.45}px) rotate(-14deg) scale(0.45)`, opacity: 1, offset: 0.7 },
    { transform: `translate(${x}px, ${y}px) rotate(-22deg) scale(0.1)`, opacity: 0.3 },
  ], { duration: 750, easing: "cubic-bezier(0.5, 0, 0.3, 1)" }).finished.finally(() => car.remove());
}

export function QuickAdd({ item }: { item: Item }) {
  const [added, setAdded] = useState(0);
  return (
    <button aria-label={`Add ${item.name} to cart`} className="btn z-1 min-h-11! w-full self-end px-4! sm:w-auto"
      onClick={(e) => { addToCart(item, 1); driveToCart(e.currentTarget, item.image); setAdded((n) => n + 1); }}>
      <span key={added} className={added ? "pop" : ""}>{added ? "Added" : "Add"}</span>
      <span role="status" className="sr-only">{added > 0 && `${item.name} added to cart`}</span>
    </button>
  );
}

export function AddToCart({ item, available }: { item: Item; available: number }) {
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const max = Math.min(available, MAX_EACH);
  if (max < 1) return <button className="btn w-fit" disabled>Sold out</button>;
  const add = (from: HTMLElement) => { addToCart(item, quantity); driveToCart(from, item.image); setAdded((n) => n + 1); };
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-4">
        <label className="field w-24">
          Quantity
          <select className="input" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
            {Array.from({ length: max }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
          </select>
        </label>
        <button ref={button} className="btn min-h-13! grow text-lg sm:max-w-72" onClick={(e) => add(e.currentTarget)}>
          <span key={added} className={added ? "pop" : ""}>{added ? "Added. Add another?" : "Add to cart"}</span>
        </button>
      </div>
      <p role="status" className="min-h-6">
        {added > 0 && <>It is in your cart. <Link href="/cart" className="link font-bold">Go to cart</Link></>}
      </p>
    </div>
  );
}

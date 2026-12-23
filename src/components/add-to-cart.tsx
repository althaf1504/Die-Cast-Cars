"use client";
import Link from "next/link";
import { useState } from "react";
import { addToCart, MAX_EACH, type CartItem } from "@/lib/cart";

export function AddToCart({ item, available }: { item: Omit<CartItem, "quantity">; available: number }) {
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const max = Math.min(available, MAX_EACH);
  if (max < 1) return <button className="btn" disabled>Sold out</button>;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="field w-24">
          Quantity
          <select className="input" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
            {Array.from({ length: max }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
          </select>
        </label>
        <button className="btn grow sm:grow-0" onClick={() => { addToCart(item, quantity); setAdded(true); }}>Add to cart</button>
      </div>
      <p role="status" className="min-h-6">
        {added && <>Added to your cart. <Link href="/cart" className="link">Go to cart</Link></>}
      </p>
    </div>
  );
}

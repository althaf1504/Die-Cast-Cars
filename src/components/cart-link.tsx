"use client";
import Link from "next/link";
import { useCart } from "@/lib/cart";

export function CartLink() {
  const count = useCart().items.reduce((sum, i) => sum + i.quantity, 0);
  return (
    <Link id="cart-link" href="/cart" className="flex items-center gap-2 font-bold hover:underline">
      Cart
      <span key={count} aria-label={`${count} items`} className={`min-w-8 rounded-md bg-sun px-1.5 text-center leading-7 tabular-nums text-ink ${count ? "bump" : ""}`}>{count}</span>
    </Link>
  );
}

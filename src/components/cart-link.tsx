"use client";
import Link from "next/link";
import { useCart } from "@/lib/cart";

export function CartLink() {
  const count = useCart().items.reduce((sum, i) => sum + i.quantity, 0);
  return (
    <Link href="/cart" className="flex items-center gap-2 font-bold hover:underline">
      Cart
      <span aria-label={`${count} items`} className="min-w-7 rounded-sm bg-paint px-1.5 pt-0.5 text-center tabular-nums text-tarmac">{count}</span>
    </Link>
  );
}

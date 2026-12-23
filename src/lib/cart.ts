"use client";
import { useSyncExternalStore } from "react";

export type CartItem = { id: number; slug: string; name: string; image: string | null; price: number; quantity: number };
type Cart = { items: CartItem[]; coupon: string };

const KEY = "cart";
const EMPTY: Cart = { items: [], coupon: "" };
const listeners = new Set<() => void>();
let raw: string | null = null;
let cart = EMPTY;

function read(): Cart {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    return cart; // storage is blocked: the cart lasts until the page closes
  }
  if (stored !== raw) {
    raw = stored;
    try {
      const parsed = JSON.parse(stored ?? "");
      cart = Array.isArray(parsed?.items) ? { items: parsed.items, coupon: String(parsed.coupon ?? "") } : EMPTY;
    } catch {
      cart = EMPTY;
    }
  }
  return cart;
}

function write(next: Cart) {
  cart = next;
  try {
    raw = JSON.stringify(next);
    localStorage.setItem(KEY, raw);
  } catch {}
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export const MAX_EACH = 20;
export const useCart = () => useSyncExternalStore(subscribe, read, () => EMPTY);
/** False while the server's version of the page is showing. */
export const useReady = () => useSyncExternalStore(subscribe, () => true, () => false);

export function addToCart(item: Omit<CartItem, "quantity">, quantity: number) {
  const { items, coupon } = read();
  const already = items.find((i) => i.id === item.id)?.quantity ?? 0;
  const line = { ...item, quantity: Math.min(already + quantity, MAX_EACH) };
  write({ coupon, items: already ? items.map((i) => (i.id === item.id ? line : i)) : [...items, line] });
}
export function setQuantity(id: number, quantity: number) {
  const { items, coupon } = read();
  write({ coupon, items: quantity < 1 ? items.filter((i) => i.id !== id) : items.map((i) => (i.id === id ? { ...i, quantity } : i)) });
}
export const setCoupon = (coupon: string) => write({ ...read(), coupon });
export const clearCart = () => write(EMPTY);

"use client";
import { useEffect, useState } from "react";
import { getQuote } from "@/app/actions";
import { useCart } from "@/lib/cart";
import type { Quote } from "@/lib/types";

/** Asks the server what the cart costs whenever it changes. */
export function useQuote(deliveryId?: number, pin?: string, gift?: boolean) {
  const { items, coupon } = useCart();
  const [attempt, setAttempt] = useState(0);
  const basket = {
    items: items.map((i) => ({ product_id: i.id, quantity: i.quantity })),
    ...(coupon && { coupon_code: coupon }),
    ...(deliveryId && { delivery_method_id: deliveryId }),
    ...(pin && { postal_code: pin }),
    ...(gift && { gift }),
  };
  const key = items.length ? JSON.stringify({ basket, attempt }) : "";
  const [answer, setAnswer] = useState<{ key: string; quote?: Quote; error?: string }>({ key: "" });

  useEffect(() => {
    if (!key) return;
    let stale = false;
    getQuote(JSON.parse(key).basket).then(
      (result) => stale || setAnswer({ key, ...result }),
      () => stale || setAnswer({ key, error: "The store could not be reached. Check your connection and try again." }),
    );
    return () => { stale = true; };
  }, [key]);

  const current = answer.key === key;
  return { basket, quote: current ? answer.quote : undefined, error: current ? answer.error : undefined, loading: !!key && !current, refresh: () => setAttempt((n) => n + 1) };
}

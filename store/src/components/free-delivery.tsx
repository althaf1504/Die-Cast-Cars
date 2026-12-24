import { Photo } from "@shared/photo";
import { money } from "@shared/format";
import type { Quote } from "@/lib/types";

/** How far the cart is from free delivery. */
export function FreeDelivery({ quote: q }: { quote: Quote }) {
  if (!q.free_above) return null;
  const spent = q.subtotal - q.discount - q.set_discount, free = q.delivery_fee === 0;
  const share = free ? 1 : Math.min(spent / q.free_above, 1);
  return (
    <div className="grid gap-2 overflow-hidden">
      <p>{free ? <strong>Delivery is free on this order.</strong> : <>Add <strong>{money(q.free_above - spent)}</strong> more and delivery is free.</>}</p>
      <div aria-hidden className="relative h-9">
        <div className="absolute inset-x-0 bottom-0 h-2.5 rounded-full bg-line" />
        <div className="absolute bottom-0 left-0 h-2.5 rounded-full bg-flame transition-[width] duration-700 ease-launch" style={{ width: `${share * 100}%` }} />
        <div className="absolute bottom-2 h-7 w-16 transition-[left] duration-700 ease-launch" style={{ left: `calc((100% - 4rem) * ${share})` }}><Photo src="/art/gt-side.webp" alt="" sizes="64px" className="object-contain object-bottom" /></div>
      </div>
    </div>
  );
}

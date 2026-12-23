import { ViewTransition } from "react";
import type { ProductCard as Product } from "@/lib/catalog";
import { accentOf, dateTime, LOW_STOCK, money, notYet, percentOff } from "@shared/format";
import { QuickAdd } from "./add-to-cart";
import { CarLink } from "./car-link";
import { Photo, photosOf, type Media } from "@shared/photo";
import { Stars } from "@shared/stars";

/** The usual price is struck through only while a discount is running. */
export function Price({ price, current }: { price: number; current: number }) {
  if (current >= price) return <strong className="tabular-nums">{money(price)}</strong>;
  return (
    <span className="tabular-nums">
      <span className="sr-only">Usual price </span>
      <s className="mr-2 font-medium text-ink-soft">{money(price)}</s>
      <span className="sr-only">, now </span>
      <strong className="text-stop">{money(current)}</strong>
    </span>
  );
}

/** What shoppers are told about stock. Null when there is plenty. */
export function stockNote(p: { stock: number; sell_without_stock: boolean; launch_at: string | null }) {
  if (notYet(p.launch_at)) return `Drops ${dateTime(p.launch_at!)}`;
  if (p.sell_without_stock) return null;
  if (p.stock < 1) return "Sold out";
  return p.stock < LOW_STOCK ? `Only ${p.stock} left` : null;
}

export const dropSize = (stock: number) => `${stock < LOW_STOCK ? "Only " : ""}${stock} in this drop.`;

const Shot = ({ photo, second }: { photo: Media | undefined; second?: boolean }) => (
  <div data-photo={second ? undefined : photo?.plain ? "plain" : "full"} className={`shot ${second ? "shot-2" : "shot-1"} ${photo?.plain ? "photo-shot" : ""}`}>
    <div className="roller absolute inset-0">
      <Photo src={photo?.url} alt="" sizes="(min-width: 1024px) 25vw, 50vw" className={photo ? (photo.plain ? "object-contain p-[6%]" : "photo-full") : "h-full"} />
    </div>
  </div>
);

/** `still` leaves out the morph into the product page, for a product that is on the page twice. */
export function ProductCard({ product: p, still }: { product: Product; still?: boolean }) {
  const [first, second] = photosOf(p.product_images);
  const note = stockNote(p), soldOut = note === "Sold out", soon = notYet(p.launch_at), off = percentOff(p.price, p.current_price);
  const stage = (
    <div className={`stage ${second ? "has-second" : ""} ${soldOut ? "grayscale" : ""}`}>
      <Shot photo={first} />
      {second && <Shot photo={second} second />}
    </div>
  );
  return (
    <article data-car className="card" style={{ "--accent": accentOf(p.accent) } as React.CSSProperties}>
      {still ? stage : <ViewTransition name={`car-${p.id}`} share={{ haul: "none", default: "morph" }} default="none">{stage}</ViewTransition>}
      <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex flex-wrap justify-between gap-1 text-xs [&_.flag]:px-2 sm:text-base">
        {off > 0 && !soldOut ? <span className="flag">{off}% off</span> : <span />}
        {note && <span className={`flag ${soldOut ? "bg-ink! text-white!" : "bg-white!"}`}>{note}</span>}
      </div>
      <div className="grid grow grid-rows-[auto_1fr_auto] content-start gap-x-3 gap-y-1.5 px-1 pt-3 sm:grid-cols-[1fr_auto] sm:grid-rows-[auto_1fr]">
        <h3 className="col-span-full leading-snug">
          <CarLink href={`/product/${p.slug}`} className="after:absolute after:inset-0 hover:underline">{p.name}</CarLink>
        </h3>
        <div className="grid content-start gap-0.5">
          <p className="hint">{[p.brand, p.scale && `${p.scale} scale`].filter(Boolean).join(", ")}</p>
          {!!p.rating?.count && <Stars value={p.rating.average!} count={p.rating.count} />}
          <span className="text-lg"><Price price={p.price} current={p.current_price} /></span>
        </div>
        {!soldOut && !soon && <QuickAdd item={{ id: p.id, slug: p.slug, name: p.name, price: p.current_price, image: first?.url ?? null }} />}
      </div>
    </article>
  );
}

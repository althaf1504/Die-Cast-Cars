import Link from "next/link";
import type { ProductCard as Product } from "@/lib/catalog";
import { money } from "@/lib/format";
import { Photo } from "./photo";
import { Stars } from "./stars";

export const mainPhoto = (p: { product_images: { url: string; alt: string; position: number }[] }) =>
  [...p.product_images].sort((a, b) => a.position - b.position)[0];

export function Price({ price, current }: { price: number; current: number }) {
  return (
    <span className="tabular-nums">
      {current < price && <span className="sr-only">Offer price </span>}
      <strong className={current < price ? "text-brake" : ""}>{money(current)}</strong>
      {current < price && (
        <>
          <span className="sr-only">, usual price </span>
          <s className="ml-2 text-tarmac-soft">{money(price)}</s>
        </>
      )}
    </span>
  );
}

export function ProductCard({ product: p }: { product: Product }) {
  const photo = mainPhoto(p);
  const soldOut = p.stock < 1 && !p.sell_without_stock;
  return (
    <article className="relative flex flex-col">
      <div className="bay aspect-[4/3]">
        <Photo src={photo?.url} alt="" sizes="(min-width: 1024px) 25vw, 50vw" className={`car absolute inset-0 h-full w-full p-3 sm:p-5 ${soldOut ? "opacity-40" : ""}`} />
        {soldOut && <span className="absolute left-3 top-3 bg-tarmac px-2 pb-0.5 pt-1 text-sm font-bold text-white">Sold out</span>}
      </div>
      <div className="grid gap-0.5 px-2 pt-3">
        <h3 className="leading-snug">
          <Link href={`/product/${p.slug}`} className="after:absolute after:inset-0 hover:underline">{p.name}</Link>
        </h3>
        <p className="hint">{[p.brand, p.scale && `${p.scale} scale`].filter(Boolean).join(", ")}</p>
        {!!p.rating?.count && <Stars value={p.rating.average!} count={p.rating.count} />}
        <Price price={p.price} current={p.current_price} />
      </div>
    </article>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";
import { ActualSize } from "@/components/actual-size";
import { AddToCart } from "@/components/add-to-cart";
import { Countdown } from "@/components/countdown";
import { Offer } from "@/components/offer";
import { PinCheck } from "@/components/pin-check";
import { SetOffer } from "@/components/set-offer";
import { TellMe } from "@/components/tell-me";
import { photosOf } from "@shared/photo";
import { Price, ProductCard, dropSize, stockNote } from "@/components/product-card";
import { Stars } from "@shared/stars";
import { getDelivery, getPolicies, getProduct, getReviews, getSet, getSettings, getTruckOffer, listProducts } from "@/lib/catalog";
import { lengthText, sizeOf } from "@/lib/size";
import { accentOf, date, dateTime, money, notYet, percentOff } from "@shared/format";
import { Gallery } from "./gallery";

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return {};
  return { title: p.name, description: p.description.slice(0, 160) || undefined, openGraph: { images: photosOf(p.product_images).map((i) => i.url) } };
}

export default async function ProductPage({ params }: PageProps<"/product/[slug]">) {
  const p = await getProduct((await params).slug);
  if (!p) notFound();
  const [reviews, policies, delivery, set, settings, offer] = await Promise.all([
    getReviews(p.id),
    getPolicies(),
    getDelivery(),
    getSet(p.series),
    getSettings(),
    getTruckOffer(),
  ]);
  const photos = photosOf(p.product_images);
  const videos = p.product_images.filter((m) => m.kind === "video").sort((a, b) => a.position - b.position);
  const size = sizeOf(p), soon = notYet(p.launch_at);
  const facts = [["Brand", p.brand], ["Series", p.series], ["Scale", p.scale], ["Length", size ? lengthText(size) : ""], ["Item code", p.sku]].filter(([, v]) => v);
  const off = percentOff(p.price, p.current_price), note = stockNote(p);
  const alike = p.categories ? (await listProducts({ category: p.categories.slug })).products.filter((x) => x.id !== p.id).slice(0, 4) : [];

  return (
    <div className="grid gap-16" style={{ "--accent": accentOf(p.accent) } as React.CSSProperties}>
      <div className="grid gap-8 lg:grid-cols-[3fr_2fr] lg:gap-12">
        <div className="grid content-start gap-8">
          <ViewTransition name={`car-${p.id}`} share={{ haul: "none", default: "morph" }} default="none"><div><Gallery media={[...photos, ...videos]} name={p.name} href={`/product/${p.slug}`} /></div></ViewTransition>
          {size && <div className="max-lg:hidden"><ActualSize size={size} photos={photos} /></div>}
        </div>
        <div className="grid content-start gap-5">
          <div className="grid justify-items-start gap-3">
            {p.categories && <Link href={`/shop?category=${p.categories.slug}`} className="link font-bold">{p.categories.name}</Link>}
            <h1 className="shout text-[clamp(2.2rem,1.4rem+2.6vw,3.6rem)]!">{p.name}</h1>
            {!!p.rating?.count && <a href="#reviews"><Stars value={p.rating.average!} count={p.rating.count} /></a>}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-3xl font-black">
            <Price price={p.price} current={p.current_price} />
            {off > 0 && <span className="flag text-lg">{off}% off</span>}
          </div>
          {off > 0 && p.sale_ends_at && <p className="-mt-2 font-bold text-stop">Offer ends {date(p.sale_ends_at)}</p>}
          {note && !soon && <p className="flag w-fit bg-ink! text-white!">{note}</p>}
          {soon ? (
            <div className="grid gap-4">
              <p className="text-lg"><strong>Drops {dateTime(p.launch_at!)}.</strong>{p.stock > 0 && ` ${dropSize(p.stock)}`}</p>
              <Countdown to={p.launch_at!} label={`Time until ${p.name} goes on sale`} />
              <TellMe productId={p.id} launch />
            </div>
          ) : note === "Sold out" ? <TellMe productId={p.id} /> : <AddToCart
            item={{ id: p.id, slug: p.slug, name: p.name, price: p.current_price, image: photos[0]?.url ?? null }}
            available={p.sell_without_stock ? Infinity : p.stock}
          />}
          {offer && !soon && note !== "Sold out" && <Offer offer={offer} />}
          {!soon && note !== "Sold out" && <PinCheck productId={p.id} />}
          <p>
            {delivery && (delivery.price === 0 ? "Delivery is free. " : `Delivery is ${money(delivery.price)}${delivery.free_above ? `, or free on orders of ${money(delivery.free_above)} or more` : ""}. `)}
            {policies.some((x) => x.slug === "returns") && <Link href="/policies/returns" className="link">Refunds and cancellations</Link>}
          </p>
          {p.description && <p className="max-w-prose whitespace-pre-line leading-relaxed">{p.description}</p>}
          <dl className="grid max-w-sm grid-cols-[auto_1fr] gap-x-6 gap-y-1">
            {facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-soft">{k}</dt><dd className="font-bold">{v}</dd></div>)}
          </dl>
        </div>
      </div>
      {size && <div className="lg:hidden"><ActualSize size={size} photos={photos} /></div>}
      {!soon && set.length > 1 && (
        <SetOffer series={p.series} percent={settings.set_discount} cars={set.map((c) => {
          const photo = photosOf(c.product_images)[0];
          return { id: c.id, slug: c.slug, name: c.name, price: c.current_price, image: photo?.url ?? null, plain: photo?.plain ?? false };
        })} />
      )}
      {alike.length > 0 && (
        <section className="grid gap-7">
          <h2 className="shout text-3xl! sm:text-4xl!">Park it next to these</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4 lg:gap-x-6">{alike.map((x) => <ProductCard key={x.id} product={x} />)}</div>
        </section>
      )}
      <section id="reviews" className="grid max-w-3xl gap-5">
        <h2 className="shout text-3xl! sm:text-4xl!">Reviews</h2>
        {reviews.length === 0 && <p>No reviews yet. Only people who bought this item and received it can write one.</p>}
        {reviews.map((r) => (
          <article key={r.id} className="panel grid gap-1.5">
            <Stars value={r.rating} />
            {r.title && <h3>{r.title}</h3>}
            {r.body && <p className="whitespace-pre-line">{r.body}</p>}
            <p className="hint">{r.display_name}, {date(r.created_at)}, bought here</p>
            {r.reply && <p className="mt-2 whitespace-pre-line bg-paper p-3"><strong>Store’s reply:</strong> {r.reply}</p>}
          </article>
        ))}
      </section>
    </div>
  );
}

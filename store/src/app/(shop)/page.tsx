import Link from "next/link";
import { Countdown } from "@/components/countdown";
import { Hero, type Slide } from "@/components/hero";
import { Photo, photosOf } from "@shared/photo";
import { dropSize, ProductCard, stockNote } from "@/components/product-card";
import { Stars } from "@shared/stars";
import { Track } from "@/components/track";
import { getDelivery, getDrops, getFeatured, getLanes, getLatestReviews, listProducts, type ProductCard as Product } from "@/lib/catalog";
import { accentOf, dateTime, inkOn, money, percentOff } from "@shared/format";

const toSlide = (p: Product): Slide => ({
  id: p.id, name: p.name, href: `/product/${p.slug}`, accent: accentOf(p.accent), ink: inkOn(p.accent),
  facts: [p.brand, p.scale && `${p.scale} scale`].filter(Boolean).join(", "),
  price: money(p.current_price), was: p.current_price < p.price ? money(p.price) : null, off: percentOff(p.price, p.current_price),
  note: stockNote(p), photo: photosOf(p.product_images)[0] ?? null,
});
const STEPS = [
  ["You pick it", "Pay by UPI, card or net banking."],
  ["We pack it", "You see each step on your order page."],
];

export default async function Home() {
  const [featured, newest, offers, lanes, reviews, drops, delivery] = await Promise.all([
    getFeatured(), listProducts({}), listProducts({ offers: true }), getLanes(), getLatestReviews(), getDrops(), getDelivery(),
  ]);
  const dropping = new Set(drops.map((p) => p.id));
  const deals = offers.products.filter((p) => !dropping.has(p.id)).slice(0, 4), shown = new Set([...dropping, ...deals.map((p) => p.id)]);
  const fresh = newest.products.filter((p) => !shown.has(p.id)).slice(0, 8);
  const slides = (featured.length ? featured : newest.products.slice(0, 1)).map(toSlide);
  return (
    <div className="full">
      <h1 className="sr-only">Die-cast and RC cars, delivered across India</h1>
      {slides.length > 0 ? <Hero slides={slides} /> : (
        <section className="grid min-h-[30rem] content-center justify-items-center gap-4 overflow-hidden bg-sun px-4 py-12 text-center">
          <div className="relative h-40 w-full max-w-md"><Photo src="/art/gt-side.webp" alt="" sizes="28rem" priority className="roll-in object-contain" /></div>
          <p className="shout text-5xl">The first cars are on their way</p>
        </section>
      )}

      {drops.length > 0 && (
        <section className="bg-ink text-white">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14">
            <h2 className="shout text-4xl! sm:text-5xl!">Next to drop</h2>
            {drops.map((p) => (
              <article key={p.id} data-car className="group relative grid items-center gap-6 md:grid-cols-2 md:gap-12" style={{ "--accent": accentOf(p.accent) } as React.CSSProperties}>
                <div className="stage aspect-[16/10] rounded-[20px]"><div className="absolute inset-0 mix-blend-multiply transition-transform duration-500 ease-launch group-hover:scale-105"><Photo src={photosOf(p.product_images)[0]?.url} alt="" sizes="(min-width: 768px) 45vw, 100vw" className="object-contain p-[5%]" /></div></div>
                <div className="grid justify-items-start gap-4">
                  <h3 className="shout text-3xl! sm:text-4xl!">{p.name}</h3>
                  <p className="text-lg">{dateTime(p.launch_at!)}, {money(p.current_price)}{p.stock > 0 && `. ${dropSize(p.stock)}`}</p>
                  <Countdown to={p.launch_at!} label={`Time until ${p.name} goes on sale`} />
                  <Link href={`/product/${p.slug}`} className="btn after:absolute after:inset-0">Get a reminder</Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <div className="mx-auto grid w-full max-w-7xl gap-20 px-4 py-16">
        {lanes.length > 1 && (
          <section className="grid gap-7">
            <h2 className="shout text-4xl! sm:text-5xl!">Pick your lane</h2>
            <div className="lanes px-0 md:px-6">
              {lanes.map((c) => {
                const p = c.products[0], photo = photosOf(p.product_images)[0];
                return (
                  <Link key={c.id} href={`/shop?category=${c.slug}`} className="lane" style={{ "--accent": accentOf(p.accent), color: inkOn(p.accent) } as React.CSSProperties}>
                    {photo && <span className="lane-car"><span className="roller absolute inset-0"><Photo src={photo.url} alt="" sizes="(min-width: 768px) 40vw, 60vw" className="object-contain" /></span></span>}
                    <span className="shout absolute bottom-4 left-6 right-4 text-2xl leading-none! lg:text-3xl">{c.name}</span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {deals.length > 0 && (
          <section className="grid gap-7">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="shout text-4xl! sm:text-5xl!">Price drops</h2>
              {offers.count > deals.length && <Link href="/shop?offers=1" className="link font-bold">See all {offers.count} offers</Link>}
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4 lg:gap-x-6">{deals.map((p) => <ProductCard key={p.id} product={p} />)}</div>
          </section>
        )}

        {fresh.length > 0 && (
          <section className="grid gap-7">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="shout text-4xl! sm:text-5xl!">Fresh out of the box</h2>
              <Link href="/shop" className="link font-bold">See every model</Link>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4 lg:gap-x-6">{fresh.map((p) => <ProductCard key={p.id} product={p} />)}</div>
          </section>
        )}

        {reviews.length > 0 && (
          <section className="grid gap-7">
            <h2 className="shout text-4xl! sm:text-5xl!">From people who bought one</h2>
            <ul className="grid gap-6 md:grid-cols-3">
              {reviews.map((r) => (
                <li key={r.id} className="grid content-start gap-2 border-l-8 border-flame pl-4">
                  <Stars value={r.rating} />
                  <p className="line-clamp-5 text-lg">{r.body}</p>
                  <p className="hint">{r.display_name}, on the <Link href={`/product/${r.products.slug}`} className="link">{r.products.name}</Link></p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <section className="overflow-hidden bg-[#dfe6ff] pt-14">
        <div className="mx-auto max-w-7xl">
          <h2 className="shout px-4 text-4xl! sm:text-5xl!">From our shelf to yours</h2>
          <div className="pt-8"><Track /></div>
          <ol className="grid gap-6 px-4 pb-14 pt-6 md:grid-cols-3">
            {[...STEPS, ["It rolls to your door", `Tracked with the courier, anywhere in India.${delivery?.price && delivery.free_above ? ` Free on orders of ${money(delivery.free_above)} or more.` : ""}`]].map(([title, text]) => <li key={title}><h3 className="text-xl!">{title}</h3><p className="text-ink-soft">{text}</p></li>)}
          </ol>
        </div>
      </section>
    </div>
  );
}

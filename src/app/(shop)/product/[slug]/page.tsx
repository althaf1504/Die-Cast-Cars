import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCart } from "@/components/add-to-cart";
import { Photo } from "@/components/photo";
import { Price } from "@/components/product-card";
import { Stars } from "@/components/stars";
import { getPolicies, getProduct, getReviews } from "@/lib/catalog";
import { date } from "@/lib/format";
import { publicDb } from "@/lib/supabase/public";

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const p = await getProduct((await params).slug);
  if (!p) return {};
  return { title: p.name, description: p.description.slice(0, 160) || undefined, openGraph: { images: p.product_images.map((i) => i.url) } };
}

export default async function ProductPage({ params }: PageProps<"/product/[slug]">) {
  const p = await getProduct((await params).slug);
  if (!p) notFound();
  const [reviews, policies, { data: delivery }] = await Promise.all([
    getReviews(p.id),
    getPolicies(),
    publicDb().from("delivery_methods").select("min_days, max_days").eq("active", true).order("position").order("id").limit(1).maybeSingle(),
  ]);
  const photos = [...p.product_images].sort((a, b) => a.position - b.position);
  const facts = [["Brand", p.brand], ["Scale", p.scale], ["Item code", p.sku]].filter(([, v]) => v);

  return (
    <div className="grid gap-12">
      <div className="grid gap-8 lg:grid-cols-[3fr_2fr] lg:gap-12">
        <div className="grid content-start gap-4">
          <div className="bay aspect-[4/3] border-8 border-b-0">
            <Photo src={photos[0]?.url} alt={photos[0]?.alt || p.name} sizes="(min-width: 1024px) 60vw, 100vw" priority className="car absolute inset-0 h-full w-full p-4 sm:p-8" />
          </div>
          {photos.length > 1 && (
            <ul className="grid grid-cols-3 gap-4">
              {photos.slice(1).map((photo) => (
                <li key={photo.url} className="relative aspect-[4/3]">
                  <a href={photo.url} target="_blank" rel="noreferrer">
                    <Photo src={photo.url} alt={photo.alt || `${p.name}, another view`} sizes="20vw" className="car absolute inset-0 h-full w-full" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="grid content-start gap-5">
          <div className="grid gap-2">
            <h1>{p.name}</h1>
            {!!p.rating?.count && <a href="#reviews"><Stars value={p.rating.average!} count={p.rating.count} /></a>}
          </div>
          <div className="text-2xl"><Price price={p.price} current={p.current_price} /></div>
          {p.current_price < p.price && p.sale_ends_at && <p className="-mt-3 text-brake">Offer ends {date(p.sale_ends_at)}</p>}
          <AddToCart
            item={{ id: p.id, slug: p.slug, name: p.name, price: p.current_price, image: photos[0]?.url ?? null }}
            available={p.sell_without_stock ? Infinity : p.stock}
          />
          <p>
            {p.stock > 0 && p.stock <= 3 && !p.sell_without_stock && <strong>Only {p.stock} left. </strong>}
            {delivery && `Arrives ${delivery.min_days} to ${delivery.max_days} days after you order. `}
            {policies.some((x) => x.slug === "returns") && <Link href="/policies/returns" className="link">Refunds and cancellations</Link>}
          </p>
          {p.description && <p className="max-w-prose whitespace-pre-line leading-relaxed">{p.description}</p>}
          <dl className="grid max-w-sm grid-cols-[auto_1fr] gap-x-6 gap-y-1">
            {facts.map(([k, v]) => <div key={k} className="contents"><dt className="text-tarmac-soft">{k}</dt><dd>{v}</dd></div>)}
          </dl>
        </div>
      </div>
      <section id="reviews" className="grid max-w-3xl gap-5">
        <h2>Reviews</h2>
        {reviews.length === 0 && <p>No reviews yet. Only people who bought this item and received it can write one.</p>}
        {reviews.map((r) => (
          <article key={r.id} className="panel grid gap-1.5">
            <Stars value={r.rating} />
            {r.title && <h3>{r.title}</h3>}
            {r.body && <p className="whitespace-pre-line">{r.body}</p>}
            <p className="hint">{r.display_name}, {date(r.created_at)}, bought here</p>
            {r.reply && <p className="mt-2 whitespace-pre-line bg-concrete p-3"><strong>Store’s reply:</strong> {r.reply}</p>}
          </article>
        ))}
      </section>
    </div>
  );
}

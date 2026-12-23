import Link from "next/link";
import { Photo } from "@/components/photo";
import { mainPhoto, Price, ProductCard } from "@/components/product-card";
import { getFeatured, listProducts } from "@/lib/catalog";

export default async function Home() {
  const [[hero], { products }] = await Promise.all([getFeatured(), listProducts({})]);
  const photo = hero && mainPhoto(hero);
  return (
    <div className="grid gap-14">
      <section className="grid items-center gap-8 lg:grid-cols-[2fr_3fr]">
        <div className="grid gap-5">
          <h1 className="text-[clamp(2.6rem,1.6rem+4vw,4.75rem)]! font-black!">Small cars worth a big shelf</h1>
          <p className="max-w-prose text-lg">Die-cast models and collectables, delivered across India with tracking on every order.</p>
          <p><Link href="/shop" className="btn">See every model</Link></p>
        </div>
        {hero && (
          <div className="relative">
            <div className="bay aspect-[16/10] border-[10px] border-b-0">
              <Photo src={photo?.url} alt={photo?.alt || hero.name} sizes="(min-width: 1024px) 60vw, 100vw" priority className="car absolute inset-0 h-full w-full p-4 sm:p-10" />
            </div>
            <p className="flex flex-wrap items-baseline justify-between gap-x-4 px-3 pt-3 text-lg">
              <Link href={`/product/${hero.slug}`} className="font-extrabold after:absolute after:inset-0 hover:underline">{hero.name}</Link>
              <Price price={hero.price} current={hero.current_price} />
            </p>
          </div>
        )}
      </section>
      <section className="grid gap-6">
        <h2>Just parked</h2>
        {products.length ? (
          <div className="bays grid-cols-2 lg:grid-cols-4">{products.slice(0, 8).map((p) => <ProductCard key={p.id} product={p} />)}</div>
        ) : (
          <p>The first models arrive soon.</p>
        )}
      </section>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import { getCategories, listProducts, PAGE_SIZE } from "@/lib/catalog";

export const metadata: Metadata = { title: "Shop" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default async function Shop({ searchParams }: PageProps<"/shop">) {
  const params = await searchParams;
  const q = one(params.q)?.slice(0, 100), category = one(params.category), sort = one(params.sort), offers = params.offers !== undefined;
  const page = Math.min(Math.max(Math.trunc(Number(one(params.page))) || 1, 1), 1000);
  const [{ products, count }, categories] = await Promise.all([listProducts({ q, category, sort, page, offers }), getCategories()]);
  const name = categories.find((c) => c.slug === category)?.name;
  const link = (to: number) => `/shop?${new URLSearchParams({ ...(q && { q }), ...(category && { category }), ...(sort && { sort }), ...(offers && { offers: "1" }), page: String(to) })}`;

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="shout text-[clamp(2.4rem,1.6rem+3vw,4rem)]!">{q ? `Results for “${q}”` : (name ?? (offers ? "Price drops" : "Everything in the store"))}</h1>
          <p className="hint mt-1">{count === 1 ? "1 item" : `${count} items`}</p>
        </div>
        <form className="flex items-end gap-2">
          {q && <input type="hidden" name="q" value={q} />}
          {offers && <input type="hidden" name="offers" value="1" />}
          {category && <input type="hidden" name="category" value={category} />}
          <label className="field">
            Sort by
            <select name="sort" defaultValue={sort ?? ""} className="input">
              <option value="">Newest first</option>
              <option value="price-low">Price, low to high</option>
              <option value="price-high">Price, high to low</option>
            </select>
          </label>
          <button className="btn btn-plain">Sort</button>
        </form>
      </div>
      {products.length ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4 lg:gap-x-6">{products.map((p) => <ProductCard key={p.id} product={p} />)}</div>
      ) : (
        <p>Nothing here yet. <Link href="/shop" className="link">See everything in the store</Link></p>
      )}
      {count > PAGE_SIZE && (
        <nav aria-label="Pages" className="flex justify-between">
          {page > 1 ? <Link href={link(page - 1)} className="btn btn-plain">Previous page</Link> : <span />}
          {page * PAGE_SIZE < count && <Link href={link(page + 1)} className="btn btn-plain">Next page</Link>}
        </nav>
      )}
    </div>
  );
}

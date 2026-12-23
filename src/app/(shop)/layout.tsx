import Link from "next/link";
import { CartLink } from "@/components/cart-link";
import { getCategories, getPolicies, getSettings } from "@/lib/catalog";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const [settings, categories, policies] = await Promise.all([getSettings(), getCategories(), getPolicies()]);
  return (
    <>
      <a href="#main" className="btn sr-only focus:not-sr-only focus:absolute focus:z-10">Skip to content</a>
      {settings.announcement && <p className="bg-paint px-4 pb-1.5 pt-2 text-center font-semibold">{settings.announcement}</p>}
      <header className="bg-tarmac text-white [--color-enamel:var(--color-paint)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4">
          <Link href="/" className="text-xl font-black tracking-tight">{settings.store_name}</Link>
          <form action="/shop" role="search" className="order-last flex w-full sm:order-none sm:w-auto sm:grow">
            <input name="q" type="search" aria-label="Search the store" placeholder="Search cars, brands, scales" className="input max-w-md" />
          </form>
          <nav aria-label="Your order" className="ml-auto flex items-center gap-5">
            <Link href="/track" className="font-bold hover:underline">Track order</Link>
            <CartLink />
          </nav>
        </div>
        <nav aria-label="Categories" className="mx-auto flex max-w-7xl gap-x-6 overflow-x-auto px-4 pb-3 font-semibold">
          <Link href="/shop" className="shrink-0 hover:underline">Everything</Link>
          {categories.map((c) => (
            <Link key={c.id} href={`/shop?category=${c.slug}`} className="shrink-0 hover:underline">{c.name}</Link>
          ))}
        </nav>
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl grow px-4 py-8 sm:py-10">{children}</main>
      <footer className="mt-10 bg-tarmac text-white [--color-enamel:var(--color-paint)]">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-6 px-4 py-8">
          <div className="max-w-sm">
            <p className="font-bold">{settings.store_name}</p>
            {settings.business_address && <p className="whitespace-pre-line text-concrete-dark">{settings.business_address}</p>}
          </div>
          <nav aria-label="Help" className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/track" className="hover:underline">Track order</Link>
            <Link href="/contact" className="hover:underline">Contact us</Link>
            {policies.map((p) => <Link key={p.slug} href={`/policies/${p.slug}`} className="hover:underline">{p.title}</Link>)}
          </nav>
        </div>
      </footer>
    </>
  );
}

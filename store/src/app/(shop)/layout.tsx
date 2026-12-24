import { cookies } from "next/headers";
import Link from "next/link";
import { CartLink } from "@/components/cart-link";
import { SendTruck } from "@/components/send-truck";
import { getCategories, getPolicies, getSettings, getTruckOffer } from "@/lib/catalog";
import { offerText } from "@shared/format";
import { truckNow } from "@shared/trucks";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const [settings, categories, policies, jar, offer] = await Promise.all([getSettings(), getCategories(), getPolicies(), cookies(), getTruckOffer()]);
  // Only decides which word to show. The account page does the real check.
  const signedIn = jar.getAll().some((c) => /^sb-.+-auth-token/.test(c.name));
  const account = <Link href={signedIn ? "/account" : "/login"} className="font-bold hover:underline">{signedIn ? "Account" : "Sign in"}</Link>;
  return (
    <>
      <SendTruck truck={truckNow(settings)} sign={offer && [offerText(offer), `with ${offer.code}`]} />
      <a href="#main" className="btn sr-only focus:not-sr-only focus:absolute focus:z-60">Skip to content</a>
      {settings.announcement && <p className="bg-sun px-4 py-2 text-center font-bold">{settings.announcement}</p>}
      <header className="top-0 z-40 bg-ink text-white sm:sticky [--color-volt:var(--color-sun)]" style={{ viewTransitionName: "site-header" }}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2.5 px-4 pb-2 pt-3">
          <Link href="/" className="shout text-lg sm:text-2xl">{settings.store_name}</Link>
          <form action="/shop" role="search" className="order-last flex w-full sm:order-none sm:w-auto sm:grow">
            <input name="q" type="search" aria-label="Search the store" placeholder="Search cars, brands, scales" className="input min-h-10! border-transparent! sm:max-w-md" />
          </form>
          <nav aria-label="Your account" className="ml-auto flex items-center gap-4 sm:gap-5">
            <Link href="/track" className="hidden font-bold hover:underline sm:block">Track order</Link>
            <Link href="/garage" className="hidden font-bold hover:underline sm:block">My Garage</Link>
            {account}
            <CartLink />
          </nav>
        </div>
        <nav aria-label="Categories" className="mx-auto flex max-w-7xl gap-x-6 overflow-x-auto px-4 pb-2.5 font-semibold [scrollbar-width:none]">
          <Link href="/garage" className="shrink-0 text-sun hover:underline sm:hidden">My Garage</Link>
          <Link href="/shop" className="shrink-0 hover:text-sun">Everything</Link>
          {categories.map((c) => (
            <Link key={c.id} href={`/shop?category=${c.slug}`} className="shrink-0 hover:text-sun">{c.name}</Link>
          ))}
          <Link href="/shop?offers=1" className="shrink-0 text-sun hover:underline">Offers</Link>
        </nav>
      </header>
      <main id="main" className="page grow">{children}</main>
      <footer className="bg-ink text-white [--color-volt:var(--color-sun)]">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 md:grid-cols-[1fr_auto]">
          <div className="grid content-start gap-3">
            <p className="shout text-4xl sm:text-5xl">{settings.store_name}</p>
            {settings.business_address && <p className="whitespace-pre-line text-line">{settings.business_address}</p>}
          </div>
          <nav aria-label="Help" className="grid grid-cols-2 content-start gap-x-10 gap-y-2.5">
            <Link href="/track" className="hover:text-sun">Track order</Link>
            <Link href="/account" className="hover:text-sun">Your account</Link>
            <Link href="/garage" className="hover:text-sun">My Garage</Link>
            <Link href="/contact" className="hover:text-sun">Contact us</Link>
            {policies.map((p) => <Link key={p.slug} href={`/policies/${p.slug}`} className="hover:text-sun">{p.title}</Link>)}
          </nav>
        </div>
      </footer>
    </>
  );
}

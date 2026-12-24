import type { Metadata } from "next";
import Link from "next/link";
import { photosOf } from "@shared/photo";
import { sessionDb } from "@shared/supabase/session";
import { getSettings, listProducts } from "@/lib/catalog";
import type { GarageCar } from "@/lib/types";
import { truckNow } from "@shared/trucks";
import { EmptyGarage, Garage } from "./garage";
import { ShareGarage } from "./share-garage";

export const metadata: Metadata = { title: "My Garage" };

export default async function GaragePage() {
  const db = await sessionDb();
  const { data: { user } } = await db.auth.getUser();
  const [mine, profile] = user ? await Promise.all([db.rpc("my_garage"), db.from("profiles").select("name").maybeSingle()]) : [];
  if (mine?.error) throw new Error(mine.error.message);
  const cars = (mine?.data ?? []) as unknown as GarageCar[];
  const settings = await getSettings();
  const name = (profile?.data?.name || String(user?.user_metadata.name ?? "")).split(" ")[0];
  const examples: GarageCar[] = cars.length ? [] : (await listProducts({})).products.slice(0, 5).map((p) => {
    const photo = photosOf(p.product_images)[0];
    return { id: p.id, name: p.name, slug: p.slug, series: "", accent: p.accent, on_sale: true, price: p.current_price, soon: false, can_buy: true, quantity: 0, since: null, photo: photo ? { url: photo.url, plain: photo.plain } : null };
  });
  return (
    <div className="grid gap-10">
      <header className="grid justify-items-start gap-4">
        <h1 className="shout text-[clamp(2.4rem,1.6rem+3vw,4rem)]!">{name ? `${name}’s garage` : "My Garage"}</h1>
        {cars.length > 0 && <ShareGarage cars={cars} title={name ? `${name}’s garage` : "My garage"} store={settings.store_name} truck={truckNow(settings).id} />}
        {!cars.length && (
          <>
            <p className="max-w-prose text-lg">Every car you buy parks here once it is delivered. If it belongs to a set, you also see which ones are missing.</p>
            {user ? <p className="max-w-prose">Ordered without signing in? Open that order from <Link href="/track" className="link">Track order</Link> and save it to your account.</p>
              : <div className="flex flex-wrap gap-3"><Link href="/login?next=/garage" className="btn">Sign in to see your cars</Link></div>}
          </>
        )}
      </header>
      {cars.length ? <Garage cars={cars} percent={settings.set_discount} /> : examples.length > 0 && (
        <section className="grid gap-4"><h2>Waiting to be filled</h2><EmptyGarage cars={examples} /></section>
      )}
    </div>
  );
}

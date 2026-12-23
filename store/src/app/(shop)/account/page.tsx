import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@shared/action-form";
import { AddressFields, localPhone } from "@/components/address-fields";
import { Photo } from "@shared/photo";
import type { Tables } from "@shared/database.types";
import { date, money, PAYMENT, STATUS } from "@shared/format";
import { customerDb } from "@/lib/customer";
import type { GarageCar, MyOrder } from "@/lib/types";
import { Garage } from "./garage";
import { makeDefault, removeAddress, saveAddress, saveProfile, signOut } from "./actions";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

function AddressForm({ a }: { a?: Tables<"addresses"> }) {
  return (
    <ActionForm action={saveAddress.bind(null, a?.id ?? null)} submit="Save address" resets={!a} className="mt-5 grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="field sm:col-span-2">Call it (optional)<input name="label" className="input" maxLength={40} placeholder="Home, Office" defaultValue={a?.label} /></label>
        <AddressFields values={a} />
      </div>
    </ActionForm>
  );
}

export default async function AccountPage() {
  const { db, user } = await customerDb("/account");
  const [profile, addresses, mine, garage] = await Promise.all([
    db.from("profiles").select("*").maybeSingle(),
    db.from("addresses").select("*").order("is_default", { ascending: false }).order("id"),
    db.rpc("my_orders"),
    db.rpc("my_garage"),
  ]);
  const failed = [profile, addresses, mine, garage].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const orders = mine.data as unknown as MyOrder[];
  const name = profile.data?.name || String(user.user_metadata.name ?? "");
  return (
    <div className="grid gap-14">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="shout text-[clamp(2.4rem,1.6rem+3vw,4rem)]!">{name ? `${name.split(" ")[0]}’s garage` : "Your garage"}</h1>
        <form action={signOut}><button className="btn btn-plain">Sign out</button></form>
      </header>

      <section className="grid gap-5">
        <h2 className="text-2xl!">Your cars</h2>
        <Garage cars={garage.data as unknown as GarageCar[]} />
      </section>

      <section className="grid gap-5">
        <h2 className="text-2xl!">Your orders</h2>
        {orders.length === 0 ? (
          <p className="panel max-w-prose">No orders yet. <Link href="/shop" className="link">Find your first car</Link>. Ordered as a guest? Open that order from <Link href="/track" className="link">Track order</Link> and save it here.</p>
        ) : (
          <ul className="grid gap-4">
            {orders.map((o) => (
              <li key={o.number} className="panel group relative flex flex-wrap items-center gap-x-6 gap-y-3 transition-transform duration-300 hover:translate-x-2">
                <div className="flex">
                  {o.items.slice(0, 3).map((i, n) => (
                    <div key={n} className="relative h-16 w-20"><Photo src={i.image_url} alt="" sizes="80px" className="object-contain text-xs" /></div>
                  ))}
                </div>
                <div className="min-w-48 grow">
                  <Link href={`/order/${o.token}`} className="font-bold after:absolute after:inset-0 hover:underline">
                    {o.items[0].name}{o.items.length > 1 && ` and ${o.items.length - 1} more`}
                  </Link>
                  <p className="hint">{o.number}, {date(o.created_at)}</p>
                </div>
                <p className="flag bg-ink! text-white!">{["refund_due", "refunded"].includes(o.payment_status) ? PAYMENT[o.payment_status] : STATUS[o.status]}</p>
                <strong className="min-w-20 text-right tabular-nums">{money(o.total)}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-14 lg:grid-cols-[3fr_2fr]">
        <section className="grid content-start gap-5">
          <h2 className="text-2xl!">Delivery addresses</h2>
          {addresses.data!.map((a) => (
            <div key={a.id} className="panel grid gap-4">
              <address className="not-italic">
                <strong>{a.label || a.name}</strong>{a.is_default && <span className="hint"> (used first at checkout)</span>}<br />
                {a.label && <>{a.name}<br /></>}{a.address_line1}{a.address_line2 && `, ${a.address_line2}`}<br />{a.city}, {a.state} {a.postal_code}<br />{a.phone}
              </address>
              <div className="flex flex-wrap items-start gap-3">
                {!a.is_default && <ActionForm action={makeDefault.bind(null, a.id)} submit="Use first" plain className="contents" />}
                <ActionForm action={removeAddress.bind(null, a.id)} submit="Remove" plain confirm="Remove this address from your account?" className="contents" />
              </div>
              <details><summary className="link w-fit">Change this address</summary><AddressForm key={JSON.stringify(a)} a={a} /></details>
            </div>
          ))}
          {addresses.data!.length < 10 && <details className="panel" open={!addresses.data!.length}><summary className="font-bold">Add an address</summary><AddressForm /></details>}
        </section>
        <section className="grid content-start gap-5">
          <h2 className="text-2xl!">Your details</h2>
          <ActionForm key={profile.data?.updated_at} action={saveProfile} submit="Save details" className="panel grid gap-4">
            <label className="field">Full name<input name="name" className="input" required maxLength={120} autoComplete="name" defaultValue={name} /></label>
            <label className="field">Mobile number<input name="phone" type="tel" className="input" autoComplete="tel" defaultValue={localPhone(profile.data?.phone)} /></label>
            <label className="flex items-start gap-3"><input type="checkbox" name="whatsapp_ok" defaultChecked={profile.data?.whatsapp_ok} className="mt-1 size-5 accent-volt" />Send my order updates on WhatsApp</label>
            <p className="hint">You sign in with {user.email}. <Link href="/account/password" className="link">Change password</Link></p>
          </ActionForm>
        </section>
      </div>
    </div>
  );
}

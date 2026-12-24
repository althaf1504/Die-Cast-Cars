import type { Metadata } from "next";
import Link from "next/link";
import { getPolicies, getSettings } from "@/lib/catalog";
import { paymentProvider } from "@/lib/payments";
import { publicDb } from "@/lib/supabase/public";
import { sessionDb } from "@shared/supabase/session";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  if (!paymentProvider()) {
    const { support_email } = await getSettings();
    return (
      <div className="grid justify-items-start gap-4">
        <h1 className="shout">Checkout opens soon</h1>
        <p className="max-w-prose">We are setting up online payment. Your cart is saved on this device.{support_email && ` Questions? Write to ${support_email}.`}</p>
        <Link href="/shop" className="btn">Keep looking</Link>
      </div>
    );
  }
  const { gift_on, gift_price } = await getSettings();
  const db = await sessionDb();
  const { data: { user } } = await db.auth.getUser();
  const [{ data: methods }, policies, profile, addresses] = await Promise.all([
    publicDb().from("delivery_methods").select("*").eq("active", true).order("position").order("id"),
    getPolicies(),
    user && db.from("profiles").select("name, phone, whatsapp_ok").maybeSingle(),
    user && db.from("addresses").select("*").order("is_default", { ascending: false }).order("id"),
  ]);
  const shopper = user && {
    email: user.email ?? "", name: profile?.data?.name || String(user.user_metadata.name ?? ""),
    phone: profile?.data?.phone ?? "", whatsapp_ok: profile?.data?.whatsapp_ok ?? false, addresses: addresses?.data ?? [],
  };
  return <CheckoutForm shopper={shopper} methods={methods ?? []} giftPrice={gift_on ? gift_price : null} hasTerms={policies.some((p) => p.slug === "terms")} />;
}

import type { Metadata } from "next";
import Link from "next/link";
import { getPolicies, getSettings } from "@/lib/catalog";
import { paymentProvider } from "@/lib/payments";
import { publicDb } from "@/lib/supabase/public";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  if (!paymentProvider()) {
    const { support_email } = await getSettings();
    return (
      <div className="grid justify-items-start gap-4">
        <h1>Checkout opens soon</h1>
        <p className="max-w-prose">We are setting up online payment. Your cart is saved on this device.{support_email && ` Questions? Write to ${support_email}.`}</p>
        <Link href="/shop" className="btn">Keep looking</Link>
      </div>
    );
  }
  const [{ data: methods }, policies] = await Promise.all([
    publicDb().from("delivery_methods").select("*").eq("active", true).order("position").order("id"),
    getPolicies(),
  ]);
  return <CheckoutForm methods={methods ?? []} hasTerms={policies.some((p) => p.slug === "terms")} />;
}

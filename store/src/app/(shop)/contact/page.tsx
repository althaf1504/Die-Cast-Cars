import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/catalog";

export const metadata: Metadata = { title: "Contact us" };

export default async function ContactPage() {
  const s = await getSettings();
  return (
    <div className="grid max-w-prose gap-5">
      <h1 className="shout">Contact us</h1>
      <p>Asking about an order? Include your order number. You can also check its progress under <Link href="/track" className="link">Track order</Link>.</p>
      <dl className="grid gap-3">
        {s.support_email && <div><dt className="font-bold">Email</dt><dd><a className="link" href={`mailto:${s.support_email}`}>{s.support_email}</a></dd></div>}
        {s.support_phone && <div><dt className="font-bold">Phone</dt><dd><a className="link" href={`tel:${s.support_phone}`}>{s.support_phone}</a></dd></div>}
        {s.business_address && <div><dt className="font-bold">Address</dt><dd className="whitespace-pre-line">{s.business_address}</dd></div>}
      </dl>
    </div>
  );
}

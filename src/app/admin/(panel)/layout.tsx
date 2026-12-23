import type { Metadata } from "next";
import Link from "next/link";
import { adminDb } from "@/lib/supabase/session";
import { signOut } from "../actions";
import { NavLink } from "./nav-link";

export const metadata: Metadata = { title: { default: "Manage", template: "%s | Manage" }, robots: { index: false } };

const LINKS = [
  ["/admin", "Today"], ["/admin/orders", "Orders"], ["/admin/buying", "To buy"], ["/admin/products", "Products"],
  ["/admin/coupons", "Coupons"], ["/admin/delivery", "Delivery"], ["/admin/reviews", "Reviews"], ["/admin/policies", "Pages"], ["/admin/settings", "Settings"],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await adminDb();
  return (
    <div className="manage flex grow flex-col lg:flex-row">
      <nav aria-label="Admin" className="flex shrink-0 gap-1 overflow-x-auto bg-ink p-3 text-white [--color-volt:var(--color-sun)] lg:w-52 lg:flex-col lg:p-4">
        {LINKS.map(([href, label]) => <NavLink key={href} href={href}>{label}</NavLink>)}
        <div className="flex shrink-0 gap-1 lg:mt-auto lg:flex-col">
          <Link href="/" className="px-3 py-2 hover:underline">See the store</Link>
          <form action={signOut}><button className="px-3 py-2 hover:underline">Sign out</button></form>
        </div>
      </nav>
      <main className="mx-auto w-full max-w-6xl min-w-0 grow p-4 sm:p-8">{children}</main>
    </div>
  );
}

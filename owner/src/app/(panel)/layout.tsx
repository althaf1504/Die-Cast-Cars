import { adminDb } from "@/lib/admin";
import { getRestock } from "@/lib/restock";
import { storeUrl } from "@/lib/store-url";
import { signOut } from "@/app/actions";
import { NavLink } from "./nav-link";

const LINKS = [
  ["/", "Today"], ["/orders", "Orders"], ["/restock", "Restock"], ["/waiting", "Waiting list"], ["/buying", "To buy"], ["/products", "Products"],
  ["/coupons", "Coupons"], ["/delivery", "Delivery"], ["/reviews", "Reviews"], ["/policies", "Pages"], ["/trucks", "Tow truck"], ["/settings", "Settings"],
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await adminDb();
  const { soldOut, low } = await getRestock();
  const short = soldOut.length + low.length;
  return (
    <div className="flex grow flex-col lg:flex-row">
      <nav aria-label="Main" className="flex shrink-0 gap-1 overflow-x-auto border-line bg-white p-2 max-lg:border-b lg:sticky lg:top-0 lg:h-dvh lg:w-48 lg:flex-col lg:border-r lg:p-3">
        {LINKS.map(([href, label]) => <NavLink key={href} href={href}>{label}{href === "/restock" && short > 0 && <span className="ml-2 text-stop"><span className="sr-only">, products short: </span>{short}</span>}</NavLink>)}
        <div className="flex shrink-0 gap-1 lg:mt-auto lg:flex-col">
          <a href={storeUrl()} target="_blank" className="px-3 py-1.5 hover:underline">Open the store</a>
          <form action={signOut}><button className="px-3 py-1.5 hover:underline">Sign out</button></form>
        </div>
      </nav>
      <main className="mx-auto w-full max-w-6xl min-w-0 grow p-4 sm:p-6">{children}</main>
    </div>
  );
}

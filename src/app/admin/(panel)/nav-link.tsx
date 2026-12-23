"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const here = href === "/admin" ? path === href : path.startsWith(href);
  return (
    <Link href={href} aria-current={here ? "page" : undefined} className={`shrink-0 rounded-sm px-3 pb-1.5 pt-2 font-semibold ${here ? "bg-paint text-tarmac" : "hover:underline"}`}>
      {children}
    </Link>
  );
}

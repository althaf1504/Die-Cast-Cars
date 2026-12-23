"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname();
  const here = href === "/" ? path === href : path.startsWith(href);
  return (
    <Link href={href} aria-current={here ? "page" : undefined} className={`shrink-0 rounded-md px-3 py-1.5 ${here ? "bg-paper font-semibold" : "hover:underline"}`}>
      {children}
    </Link>
  );
}

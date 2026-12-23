"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addTransitionType, startTransition, useEffect, useRef } from "react";
import { pickUp, warmUp } from "@/lib/haul";

/** A link to a model's page. The photo marked data-photo in the nearest data-car is what the vintage car carries there. */
export function CarLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const timer = setTimeout(warmUp, 1500);
    return () => clearTimeout(timer);
  }, []);
  return (
    <Link ref={link} href={href} className={className} onNavigate={(e) => {
      const photo = link.current?.closest("[data-car]")?.querySelector<HTMLElement>("[data-photo]");
      const open = () => startTransition(() => {
        addTransitionType("haul");
        router.push(href);
      });
      if (!pickUp(photo?.querySelector("img") ?? null, photo?.dataset.photo === "plain", href, open)) return;
      e.preventDefault();
      router.prefetch(href, { kind: "full" });
    }}>
      {children}
    </Link>
  );
}

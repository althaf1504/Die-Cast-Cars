"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addTransitionType, startTransition, useEffect, useRef } from "react";
import { towAway, warmUp } from "@/lib/haul";

/** A link to a model's page. The photo marked data-photo in the nearest data-car is what the tow truck takes there. */
export function CarLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const timer = setTimeout(warmUp, 1500);
    return () => clearTimeout(timer);
  }, []);
  // Pointing at a model fetches its page, so that it is ready when the truck has left.
  const ready = () => router.prefetch(href, { kind: "full" });
  return (
    <Link ref={link} href={href} className={className} onPointerEnter={ready} onPointerDown={ready} onFocus={ready} onNavigate={(e) => {
      const photo = link.current?.closest("[data-car]")?.querySelector<HTMLElement>("[data-photo]");
      const open = () => startTransition(() => {
        addTransitionType("haul");
        router.push(href);
      });
      if (!towAway(photo?.querySelector("img") ?? null, photo?.dataset.photo === "plain", href, open)) return;
      e.preventDefault();
      ready();
    }}>
      {children}
    </Link>
  );
}

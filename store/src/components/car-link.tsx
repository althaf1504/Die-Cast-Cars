"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { pickUp, warmUp } from "@/lib/haul";

/** A link to a model's page. The photo marked data-photo in the nearest data-car is what the vintage car carries there. */
export function CarLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const router = useRouter();
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const timer = setTimeout(warmUp, 1500);
    return () => clearTimeout(timer);
  }, []);
  // Pointing at a model fetches its page, so that a click opens it at once.
  const ready = () => router.prefetch(href, { kind: "full" });
  return (
    <Link ref={link} href={href} className={className} transitionTypes={["haul"]} onPointerEnter={ready} onPointerDown={ready} onFocus={ready} onNavigate={() => {
      const photo = link.current?.closest("[data-car]")?.querySelector<HTMLElement>("[data-photo]");
      pickUp(photo?.querySelector("img") ?? null, photo?.dataset.photo === "plain", href);
    }}>
      {children}
    </Link>
  );
}

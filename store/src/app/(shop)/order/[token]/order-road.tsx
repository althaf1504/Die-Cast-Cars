"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/haul";
import { STATUS } from "@shared/format";
import type { Truck } from "@shared/trucks";

const STEPS = ["confirmed", "processing", "shipped", "out_for_delivery", "delivered"];
const placeOf = (step: number) => (step + 0.5) / STEPS.length;

/** The tow truck bringing the ordered car, as far along the road as the order is. */
export function OrderRoad({ status, truck, photo, plain }: { status: string; truck: Truck; photo: string | null; plain: boolean }) {
  const step = STEPS.indexOf(status), done = status === "delivered";
  const road = useRef<HTMLDivElement>(null), picture = useRef<HTMLImageElement>(null), stoodAt = useRef<number | null>(null);
  const [riding, setRiding] = useState(false);

  useEffect(() => {
    const el = road.current!, img = picture.current;
    if (step < 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ride = new AbortController(), width = 0, closed = false;
    const go = (from: number | null) => {
      if (closed) return;
      ride.abort();
      ride = new AbortController();
      width = el.clientWidth;
      setRiding(true);
      track(el, truck, img, plain, { from, to: placeOf(step), done }, ride.signal);
      stoodAt.current = placeOf(step);
    };
    // The car's photo first, but a slow photo does not hold the truck up for long.
    const loaded = img && !img.complete ? Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]) : Promise.resolve();
    loaded.then(() => go(stoodAt.current));
    const resized = new ResizeObserver(() => { if (width && el.clientWidth !== width) go(done ? null : stoodAt.current); });
    resized.observe(el);
    return () => { closed = true; ride.abort(); resized.disconnect(); };
  }, [step, done, truck, plain, photo]);

  if (step < 0) return null;
  return (
    <div className="grid gap-3 overflow-hidden rounded-[14px] bg-[#dfe6ff] px-4 pb-5 pt-4 sm:px-6">
      <div ref={road} aria-hidden className="relative isolate -mx-4 h-32 overflow-hidden sm:-mx-6 sm:h-40">
        <div className="absolute inset-x-0 bottom-0 h-4 border-b-4 border-[#b93400] bg-flame" />
        {/* Stands here without motion, and until the drive starts. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/tow/${truck.id}.webp`} alt="" className="absolute bottom-4 w-[min(36%,230px)]" style={{ left: `clamp(6px, calc(${placeOf(step) * 100}% - min(18%, 115px)), calc(100% - min(36%, 230px) - 6px))`, visibility: riding ? "hidden" : undefined }} />
        {photo && <Image ref={picture} src={photo} alt="" width={320} height={240} loading="eager" className="absolute left-0 top-0 w-px opacity-0" unoptimized={photo.endsWith(".svg")} />}
      </div>
      <ol className="grid gap-1 sm:grid-cols-5" aria-label="Delivery progress">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className={`sm:text-center ${i === step ? "text-lg font-extrabold" : i < step ? "font-bold" : "text-ink-soft"}`}>
            {STATUS[s]}<span className="sr-only">{i < step ? " (done)" : i > step ? " (not yet)" : ""}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

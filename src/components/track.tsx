"use client";
import { useEffect, useRef } from "react";

const ROUTE = "M-60 330 H250 C330 330 372 330 420 322 C560 298 602 40 470 40 C338 40 384 298 520 324 C600 338 660 330 720 270 C790 200 850 200 910 262 C950 304 990 330 1060 330 H1270";

/** An orange toy track with a loop. The car goes as far along it as the visitor has scrolled. */
export function Track() {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = svg.current!;
    el.pauseAnimations();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return el.setCurrentTime(1.5);
    let frame = 0, at = 0, target = 0;
    const step = () => {
      at += (target - at) * 0.12; // coasts to a stop instead of snapping
      el.setCurrentTime(at);
      frame = Math.abs(target - at) > 0.002 ? requestAnimationFrame(step) : 0;
    };
    const onScroll = () => {
      const box = el.getBoundingClientRect();
      target = Math.min(9.99, Math.max(0, ((innerHeight * 0.95 - box.top) / (innerHeight * 0.75 + box.height * 0.4)) * 10));
      if (!frame) frame = requestAnimationFrame(step);
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    return () => { removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, []);
  return (
    <svg ref={svg} viewBox="0 0 1200 370" aria-hidden className="w-full overflow-visible">
      <g fill="none" strokeLinejoin="round">
        <path d={ROUTE} stroke="#b93400" strokeWidth="26" transform="translate(0 5)" />
        <path d={ROUTE} stroke="#ff5a1f" strokeWidth="24" />
        <path d={ROUTE} stroke="#ff8a4f" strokeWidth="4" transform="translate(0 -8)" />
        <path d={ROUTE} stroke="#c94310" strokeWidth="3" strokeDasharray="2 58" />
      </g>
      <g>
        <image href="/art/gt-side.webp" x="-70" y="-63" width="140" height="52" />
        <animateMotion dur="10s" fill="freeze" rotate="auto" path={ROUTE} />
      </g>
    </svg>
  );
}

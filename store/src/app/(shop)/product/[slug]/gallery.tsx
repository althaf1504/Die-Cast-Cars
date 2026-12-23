"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { deliver } from "@/lib/haul";
import { Photo, type Media } from "@shared/photo";

/** The product on its lit stand. It opens whole; a click looks closer; videos play in place. */
export function Gallery({ media, name, href }: { media: Media[]; name: string; href: string }) {
  const [at, setAt] = useState(0);
  const zoom = useRef<HTMLDivElement>(null);
  const m = media[at];
  useLayoutEffect(() => {
    if (zoom.current) deliver(zoom.current, href);
  }, [href]);
  const [close, setClose] = useState(false);
  const look = (e: React.PointerEvent | React.MouseEvent) => {
    if (!zoom.current || !e.clientX) return; // a key press has no position, and looks at the middle
    const box = e.currentTarget.getBoundingClientRect();
    zoom.current.style.transformOrigin = `${((e.clientX - box.left) / box.width) * 100}% ${((e.clientY - box.top) / box.height) * 100}%`;
  };
  return (
    <div className="grid content-start gap-4">
      <div className="stage aspect-square rounded-[20px] sm:aspect-[4/3]" onPointerMove={close ? look : undefined} onPointerLeave={(e) => e.pointerType === "mouse" && setClose(false)}>
        {m?.kind === "video" ? (
          <video key={m.url} src={m.url} aria-label={m.alt || `${name}, video`} controls autoPlay muted loop playsInline className="absolute inset-0 h-full w-full bg-white object-contain" />
        ) : (
          <div ref={zoom} key={m?.url} className={`absolute inset-0 transition-transform duration-300 ${close ? "scale-190" : ""} ${m?.plain ? "mix-blend-multiply" : ""}`}>
            <Photo src={m?.url} alt={m?.alt || name} sizes="(min-width: 1024px) 60vw, 100vw" priority className={m ? (m.plain ? "object-contain p-[4%]" : "photo-full") : "h-full"} />
          </div>
        )}
        {m?.kind === "image" && <button type="button" aria-label={close ? "Show the whole photo" : "Look closer"} aria-pressed={close} onClick={(e) => { look(e); setClose(!close); }} className={`absolute inset-0 ${close ? "cursor-zoom-out" : "cursor-zoom-in"}`} />}
      </div>
      {media.length > 1 && (
        <ul className="flex flex-wrap gap-2 pl-1.5 sm:gap-3">
          {media.map((x, i) => (
            <li key={x.url}>
              <button onClick={() => { setAt(i); setClose(false); }} aria-label={x.kind === "video" ? `Play video ${i + 1}` : x.alt || `Photo ${i + 1}`} aria-current={i === at}
                className={`relative block h-14 w-[4.6rem] -skew-x-8 overflow-hidden rounded-md bg-white transition-transform duration-300 sm:h-20 sm:w-26 ${i === at ? "-translate-y-1 outline-3 outline-ink" : "hover:-translate-y-1"}`}>
                {x.kind === "video" ? (
                  <>
                    <video src={`${x.url}#t=0.1`} preload="metadata" muted playsInline tabIndex={-1} aria-hidden className="absolute inset-0 h-full w-full object-cover" />
                    <span className="absolute inset-0 grid place-items-center"><svg viewBox="0 0 20 20" aria-hidden className="size-9 rounded-full bg-ink fill-sun p-2.5"><path d="M5 3l12 7-12 7z" /></svg></span>
                  </>
                ) : <Photo src={x.url} alt="" sizes="104px" className={x.plain ? "object-contain p-1" : "object-cover"} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

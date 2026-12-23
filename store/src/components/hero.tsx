"use client";
import { useEffect, useState } from "react";
import { CarLink } from "./car-link";
import { Photo } from "@shared/photo";

export type Slide = {
  id: number; name: string; href: string; accent: string; ink: string; facts: string; price: string; was: string | null; off: number;
  note: string | null; photo: { url: string; alt: string; plain: boolean } | null;
};
const SECONDS = 7;

export function Hero({ slides }: { slides: Slide[] }) {
  const [{ now, before }, setTurn] = useState<{ now: number; before: number | null }>({ now: 0, before: null });
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const many = slides.length > 1, running = many && !paused && !held;
  const go = (to: number) => setTurn((t) => (to === t.now ? t : { now: to, before: t.now }));

  useEffect(() => {
    if (!running || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setTurn((t) => ({ now: (t.now + 1) % slides.length, before: t.now })), SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [running, now, slides.length]);

  const s = slides[now], last = before === null ? null : slides[before];
  const car = "hero-car inset-x-[2%] top-[4%] h-[46%] lg:inset-x-auto lg:right-[1%] lg:top-[6%] lg:h-[84%] lg:w-[62%]";
  const tint = (x: Slide) => ({ "--accent": x.accent }) as React.CSSProperties;
  return (
    <section data-car aria-label="Featured models" aria-roledescription="carousel" className="relative isolate overflow-hidden"
      style={{ ...tint(s), background: last?.accent ?? s.accent, color: s.ink }}
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      {last && <div className="hero-layer" style={tint(last)} />}
      <div key={`bg${now}`} className="hero-layer on" />
      {last?.photo && (
        <div key={`out${before}-${now}`} aria-hidden className={`${car} off`}><Photo src={last.photo.url} alt="" sizes="(min-width: 1024px) 62vw, 96vw" className="object-contain" /></div>
      )}
      <div key={`car${now}`} data-photo={s.photo?.plain ? "plain" : "full"} className={`${car} on`}>
        <Photo src={s.photo?.url} alt={s.photo?.alt || s.name} sizes="(min-width: 1024px) 62vw, 96vw" priority className="object-contain" />
      </div>
      <div key={`go${now}`} aria-hidden className="streaks">
        {[[18, 0], [34, 0.12], [47, 0.05], [63, 0.18], [78, 0.09]].map(([top, wait]) => <i key={top} style={{ top: `${top}%`, animationDelay: `${wait}s` }} />)}
      </div>
      <div className="relative mx-auto flex min-h-[40rem] max-w-7xl flex-col justify-end px-4 pb-6 pt-[19rem] lg:min-h-[min(44rem,82vh)] lg:pt-16">
        <div key={`words${now}`} aria-live={running ? "off" : "polite"} className="hero-words my-auto grid justify-items-start gap-4 lg:max-w-[46%]">
          <h2 className="shout text-[clamp(2.4rem,1.2rem+4.6vw,5rem)]!">{s.name}</h2>
          <p className="text-lg font-semibold">{s.facts}</p>
          <p className="flex flex-wrap items-center gap-3 text-3xl font-black tabular-nums">
            {s.was && <><span className="sr-only">Usual price </span><s className="text-xl font-semibold opacity-80">{s.was}</s><span className="sr-only">, now </span></>}
            {s.price}
            {s.off > 0 && <span className="flag text-lg">{s.off}% off</span>}
            {s.note && <span className="flag bg-white! text-lg">{s.note}</span>}
          </p>
          <CarLink href={s.href} className="btn mt-1 min-h-13! text-lg [--btn:white]">See it up close</CarLink>
        </div>
        {many && (
          <div className="mt-6 flex items-end gap-2 sm:gap-3">
            {slides.map((x, i) => (
              <button key={x.id} onClick={() => go(i)} aria-label={`Show ${x.name}`} aria-current={i === now}
                className={`relative h-14 min-w-0 flex-1 -skew-x-8 overflow-hidden rounded-md bg-white transition-transform duration-300 sm:h-18 sm:max-w-32 ${i === now ? "-translate-y-1.5" : "opacity-75 hover:-translate-y-1 hover:opacity-100"}`}>
                <Photo src={x.photo?.url} alt="" sizes="128px" className="object-contain p-1 text-xs" />
                {i === now && <span key={`${now}${running}`} className={`absolute inset-x-0 bottom-0 h-1.5 bg-ink ${running ? "timer" : ""}`} style={{ animationDuration: `${SECONDS}s` }} />}
              </button>
            ))}
            <button onClick={() => setPaused(!paused)} aria-label={paused ? "Play the slideshow" : "Pause the slideshow"} className="grid size-12 shrink-0 -skew-x-8 place-items-center rounded-md bg-ink text-white hover:bg-volt">
              <svg viewBox="0 0 20 20" className="size-5 fill-current" aria-hidden>{paused ? <path d="M5 3l12 7-12 7z" /> : <path d="M4 3h4v14H4zM12 3h4v14h-4z" />}</svg>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

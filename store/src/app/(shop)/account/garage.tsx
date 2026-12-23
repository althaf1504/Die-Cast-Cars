import Link from "next/link";
import { accentOf } from "@shared/format";
import { Photo } from "@shared/photo";
import type { GarageCar } from "@/lib/types";

function Bay({ car: c }: { car: GarageCar }) {
  const mine = c.quantity > 0;
  return (
    <li className="group relative grid content-start gap-2" style={{ "--accent": accentOf(c.accent) } as React.CSSProperties}>
      <div className={`relative aspect-[5/4] overflow-hidden rounded-[14px] ${mine ? "stage" : "border-3 border-dashed border-[#8d92b8] bg-white"}`}>
        <div className={`absolute inset-0 transition-transform duration-500 ease-launch group-hover:scale-105 ${mine ? "" : "opacity-35 grayscale"} ${c.photo?.plain ? "mix-blend-multiply" : ""}`}>
          <Photo src={c.photo?.url} alt="" sizes="(min-width: 1024px) 20vw, 45vw" className={c.photo ? (c.photo.plain ? "object-contain p-[6%]" : "photo-full") : "h-full"} />
        </div>
        {c.quantity > 1 && <span className="flag absolute right-2 top-2">{c.quantity} of these</span>}
      </div>
      <p className="leading-snug">
        {c.on_sale ? <Link href={`/product/${c.slug}`} className="font-bold after:absolute after:inset-0 hover:underline">{c.name}</Link> : <strong>{c.name}</strong>}
        {!mine && <span className="hint block">Missing from your set</span>}
      </p>
    </li>
  );
}

/** Delivered cars, parked by series, with gaps for the ones still missing. */
export function Garage({ cars }: { cars: GarageCar[] }) {
  const shelves = new Map<string, GarageCar[]>();
  for (const c of cars) shelves.set(c.series.toLowerCase(), [...(shelves.get(c.series.toLowerCase()) ?? []), c]);
  const sets = [...shelves].filter(([key]) => key).sort(([a], [b]) => a.localeCompare(b));
  const loose = shelves.get("");
  if (!cars.length) {
    return (
      <div className="panel flex flex-wrap items-center gap-6">
        <div className="relative h-20 w-44"><Photo src="/art/gt-side.webp" alt="" sizes="176px" className="object-contain opacity-35 grayscale" /></div>
        <p className="max-w-prose">Your garage is empty for now. Every car you buy parks here once it is delivered.</p>
      </div>
    );
  }
  const bays = "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5";
  return (
    <div className="grid gap-10">
      {sets.map(([key, all]) => {
        const have = all.filter((c) => c.quantity).length;
        return (
          <section key={key} className="grid gap-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <h3 className="text-xl!">{all[0].series}</h3>
              <p className={have === all.length ? "flag" : "font-bold"}>{have === all.length ? "Full set" : `${have} of ${all.length} parked`}</p>
            </div>
            <ul className={bays}>{all.map((c) => <Bay key={c.id} car={c} />)}</ul>
          </section>
        );
      })}
      {loose && <section className="grid gap-4">{sets.length > 0 && <h3 className="text-xl!">Everything else</h3>}<ul className={bays}>{loose.map((c) => <Bay key={c.id} car={c} />)}</ul></section>}
    </div>
  );
}

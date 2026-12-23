import Link from "next/link";
import { accentOf } from "@shared/format";
import { Photo } from "@shared/photo";
import type { GarageCar } from "@/lib/types";

const BAYS = "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5";

function Bay({ car: c, note = "Missing from your set" }: { car: GarageCar; note?: string }) {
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
        {!mine && <span className="hint block">{note}</span>}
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
            <ul className={BAYS}>{all.map((c) => <Bay key={c.id} car={c} />)}</ul>
          </section>
        );
      })}
      {loose && <section className="grid gap-4">{sets.length > 0 && <h3 className="text-xl!">Everything else</h3>}<ul className={BAYS}>{loose.map((c) => <Bay key={c.id} car={c} />)}</ul></section>}
    </div>
  );
}

/** A garage with nothing in it yet: empty bays, drawn with cars that are on sale. */
export const EmptyGarage = ({ cars }: { cars: GarageCar[] }) => <ul className={BAYS}>{cars.map((c) => <Bay key={c.id} car={c} note="Empty bay" />)}</ul>;

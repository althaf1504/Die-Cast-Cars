"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const UNITS: [name: string, seconds: number, wraps: number][] = [["day", 86400, Infinity], ["hour", 3600, 24], ["min", 60, 60], ["sec", 1, 60]];

/** Counts down to a launch, then reloads the page so the car can be bought. */
export function Countdown({ to, label }: { to: string; label: string }) {
  const router = useRouter();
  // Unknown until the browser takes over, because the server's second is already gone.
  const [left, setLeft] = useState<number | null>(null);
  const over = left !== null && left <= 0;
  useEffect(() => {
    const tick = () => setLeft(Math.ceil((new Date(to).getTime() - Date.now()) / 1000));
    const first = setTimeout(tick), timer = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [to]);
  useEffect(() => {
    if (!over) return;
    // The server decides when a launch is open, so ask again if this device's clock runs ahead.
    const timer = setInterval(() => router.refresh(), 3000);
    router.refresh();
    return () => clearInterval(timer);
  }, [over, router]);
  if (over) return <p role="status" className="text-xl font-black">Opening now…</p>;
  return (
    <div role="timer" aria-label={label} className="flex gap-2">
      {UNITS.map(([name, size, wraps]) => {
        const n = Math.floor((left ?? 0) / size) % wraps;
        return (
          <span key={name} className="grid w-16 -skew-x-8 justify-items-center rounded-md bg-ink py-2 text-white shadow-[inset_0_0_0_2px_var(--color-sun)] sm:w-20">
            <span className="overflow-hidden text-2xl font-black tabular-nums sm:text-3xl"><span key={n} className="pop inline-block">{left === null ? "–" : String(n).padStart(2, "0")}</span></span>
            <span className="text-xs text-line">{name}{n === 1 || size < 3600 ? "" : "s"}</span>
          </span>
        );
      })}
    </div>
  );
}

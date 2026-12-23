import { money } from "@/lib/format";

export function Totals({ t }: { t: { subtotal: number; discount: number; delivery_fee: number; total: number; coupon_code: string | null; delivery_name: string } }) {
  const rows: [string, string][] = [["Items", money(t.subtotal)]];
  if (t.coupon_code) rows.push([`Coupon ${t.coupon_code}`, t.discount ? `−${money(t.discount)}` : "Free delivery"]);
  rows.push([t.delivery_name, t.delivery_fee ? money(t.delivery_fee) : "Free"]);
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 tabular-nums">
      {rows.map(([k, v]) => <div key={k} className="contents"><dt>{k}</dt><dd className="text-right">{v}</dd></div>)}
      <dt className="border-t-2 border-tarmac pt-2 text-lg font-extrabold">Total</dt>
      <dd className="border-t-2 border-tarmac pt-2 text-right text-lg font-extrabold">{money(t.total)}</dd>
    </dl>
  );
}

import type { Metadata } from "next";
import { ActionForm } from "@shared/action-form";
import type { Tables } from "@shared/database.types";
import { dateTime, money, toLocalInput } from "@shared/format";
import { adminDb } from "@/lib/admin";
import { saveCoupon, saveSetDiscount } from "@/app/actions";

export const metadata: Metadata = { title: "Coupons" };
type Coupon = Tables<"coupons">;
const rupees = (paise: number | null) => (paise == null ? "" : String(paise / 100));

const offer = (c: Coupon) =>
  (c.kind === "percent" ? `${c.value}% off${c.max_discount ? `, up to ${money(c.max_discount)}` : ""}` : c.kind === "fixed" ? `${money(c.value)} off` : "Free delivery") +
  (c.min_subtotal ? ` on ${money(c.min_subtotal)} or more` : "");
function state(c: Coupon, now: string) {
  if (!c.active) return "Off";
  if (c.ends_at && c.ends_at <= now) return `Ended ${dateTime(c.ends_at)}`;
  if (c.usage_limit && c.used_count >= c.usage_limit) return "Fully used";
  if (c.starts_at && c.starts_at > now) return `Starts ${dateTime(c.starts_at)}`;
  return "Working now";
}

function CouponForm({ c }: { c?: Coupon }) {
  return (
    <ActionForm action={saveCoupon.bind(null, c?.id ?? null)} submit={c ? "Save coupon" : "Create coupon"} resets={!c} className="mt-4 grid gap-4 sm:grid-cols-3">
      <label className="field">Code<input name="code" className="input uppercase" required defaultValue={c?.code} placeholder="GARAGE10" /></label>
      <label className="field">Type<select name="kind" className="input" defaultValue={c?.kind ?? "percent"}><option value="percent">Percentage off</option><option value="fixed">Rupees off</option><option value="free_delivery">Free delivery</option></select></label>
      <label className="field">Amount (% or ₹)<input name="value" inputMode="decimal" className="input" defaultValue={c ? (c.kind === "fixed" ? rupees(c.value) : c.value || "") : ""} /><small>Not needed for free delivery.</small></label>
      <label className="field">Smallest order (₹)<input name="min_subtotal" inputMode="decimal" className="input" defaultValue={c?.min_subtotal ? rupees(c.min_subtotal) : ""} /></label>
      <label className="field">Most it can take off (₹)<input name="max_discount" inputMode="decimal" className="input" defaultValue={rupees(c?.max_discount ?? null)} /><small>For percentage coupons.</small></label>
      <span className="hidden sm:block" />
      <label className="field">Starts<input name="starts_at" type="datetime-local" className="input" defaultValue={toLocalInput(c?.starts_at ?? null)} /></label>
      <label className="field">Ends<input name="ends_at" type="datetime-local" className="input" defaultValue={toLocalInput(c?.ends_at ?? null)} /></label>
      <span className="hidden sm:block" />
      <label className="field">Total uses allowed<input name="usage_limit" inputMode="numeric" className="input" defaultValue={c?.usage_limit ?? ""} /><small>Blank means no limit.</small></label>
      <label className="field">Uses per customer<input name="per_customer_limit" inputMode="numeric" className="input" defaultValue={c?.per_customer_limit ?? ""} /><small>Blank means no limit.</small></label>
      <label className="flex items-center gap-2 self-center"><input type="checkbox" name="active" defaultChecked={c?.active ?? true} className="size-4 accent-volt" />Turned on</label>
    </ActionForm>
  );
}

export default async function Coupons() {
  const db = await adminDb();
  const [{ data, error }, settings] = await Promise.all([
    db.from("coupons").select("*").order("created_at", { ascending: false }),
    db.from("store_settings").select("set_discount").single(),
  ]);
  if (error || settings.error) throw new Error((error ?? settings.error)!.message);
  const now = new Date().toISOString();
  return (
    <div className="grid gap-6">
      <h1>Coupons</h1>
      <details className="panel" open={data.length === 0}><summary className="font-bold">Create a coupon</summary><CouponForm /></details>
      {data.map((c) => (
        <details key={c.id} className="panel">
          <summary><strong>{c.code}</strong> <span className="ml-2">{offer(c)}</span> <span className="hint ml-2">{state(c, now)}, used {c.used_count}{c.usage_limit ? ` of ${c.usage_limit}` : ""} {c.used_count === 1 && !c.usage_limit ? "time" : "times"}</span></summary>
          <CouponForm c={c} />
        </details>
      ))}
      <section className="grid gap-3">
        <h2>Full set discount</h2>
        <ActionForm action={saveSetDiscount} submit="Save" plain className="panel flex flex-wrap items-end gap-3">
          <label className="field max-w-xl">Percent off<input name="set_discount" inputMode="numeric" className="input w-24!" required defaultValue={settings.data.set_discount} /><small>For an order with every car of a series, or the last ones a customer still needs. 0 turns it off. It does not add up with a coupon: the customer gets whichever saves more. You set a car’s series on its product page.</small></label>
        </ActionForm>
      </section>
    </div>
  );
}

import type { Metadata } from "next";
import { ActionForm } from "@shared/action-form";
import { offerText } from "@shared/format";
import { Photo } from "@shared/photo";
import { TRUCKS, truckNow, USUAL } from "@shared/trucks";
import { mediaUrl } from "@/components/thumb";
import { adminDb } from "@/lib/admin";
import { saveTruck } from "@/app/actions";

export const metadata: Metadata = { title: "Tow truck" };

export default async function Trucks() {
  const db = await adminDb();
  const [{ data: s, error }, coupons, live] = await Promise.all([
    db.from("store_settings").select("truck, truck_until, truck_coupon_id").single(),
    db.from("coupons").select("id, code, kind, value").eq("active", true).order("created_at", { ascending: false }),
    db.rpc("truck_offer"),
  ]);
  if (error || coupons.error || live.error) throw new Error((error ?? coupons.error ?? live.error)!.message);
  const now = truckNow(s), last = now.id === s.truck ? s.truck_until : null;
  const day = last && new Date(last).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="grid gap-6">
      <h1>Tow truck</h1>
      <p>Shoppers now see <strong>{now.name}</strong>{day && <> until the end of {day}, and then the {TRUCKS[0].name}</>}.</p>
      {now.id === s.truck && s.truck_coupon_id && !live.data && <p className="error">The coupon on the banner does not work right now, so the truck drives without a banner.</p>}
      <ActionForm key={`${now.id}${last}${s.truck_coupon_id}`} action={saveTruck} submit="Use this truck" className="grid gap-6">
        <fieldset>
          <legend className="mb-3 font-bold">Pick a truck</legend>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {TRUCKS.map((t) => (
              <label key={t.id} className="panel grid cursor-pointer content-start gap-2 has-checked:outline-3 has-checked:outline-ink">
                <span className="relative block aspect-[2/1]"><Photo src={mediaUrl(`/tow/${t.id}.webp`)} alt="" sizes="18rem" className="object-contain" /></span>
                <span className="flex items-start gap-2 font-bold"><input type="radio" name="truck" value={t.id} defaultChecked={t.id === now.id} required className="mt-1" />{t.name}</span>
                <small>{t.about}{t.id === USUAL && ". Comes back by itself after a festival"}.</small>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field max-w-xs">Last day<input type="date" name="truck_until" className="input" defaultValue={last ?? ""} /><small>After this day the {TRUCKS[0].name} comes back. Blank keeps your truck until you change it.</small></label>
        <label className="field max-w-md">Offer on its banner
          <select name="truck_coupon_id" className="input" defaultValue={now.id === s.truck ? s.truck_coupon_id ?? "" : ""}>
            <option value="">No banner</option>
            {coupons.data!.map((c) => <option key={c.id} value={c.id}>{c.code}, {offerText(c).toLowerCase()}</option>)}
          </select>
          <small>Pick one of your <a href="/coupons" className="link">coupons</a>. Everyone then sees its code. The banner goes away by itself when the coupon ends or is used up, and when the truck leaves.</small>
        </label>
      </ActionForm>
    </div>
  );
}

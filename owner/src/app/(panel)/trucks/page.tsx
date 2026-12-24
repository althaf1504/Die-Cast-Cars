import type { Metadata } from "next";
import { ActionForm } from "@shared/action-form";
import { Photo } from "@shared/photo";
import { TRUCKS, truckNow, USUAL } from "@shared/trucks";
import { mediaUrl } from "@/components/thumb";
import { adminDb } from "@/lib/admin";
import { saveTruck } from "@/app/actions";

export const metadata: Metadata = { title: "Tow truck" };

export default async function Trucks() {
  const db = await adminDb();
  const { data: s, error } = await db.from("store_settings").select("truck, truck_until").single();
  if (error) throw new Error(error.message);
  const now = truckNow(s), last = now.id === s.truck ? s.truck_until : null;
  const day = last && new Date(last).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="grid gap-6">
      <h1>Tow truck</h1>
      <p>Shoppers now see <strong>{now.name}</strong>{day && <> until the end of {day}, and then the {TRUCKS[0].name}</>}.</p>
      <ActionForm key={now.id + last} action={saveTruck} submit="Use this truck" className="grid gap-6">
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
      </ActionForm>
    </div>
  );
}

import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { adminDb } from "@/lib/supabase/session";
import { removeCategory, saveCategory, saveSettings } from "../../actions";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings() {
  const db = await adminDb();
  const [{ data: s }, { data: categories }] = await Promise.all([
    db.from("store_settings").select("*").single(),
    db.from("categories").select("*").order("position").order("name"),
  ]);
  return (
    <div className="grid gap-10">
      <h1>Settings</h1>
      <ActionForm action={saveSettings} submit="Save settings" className="panel grid gap-4 sm:grid-cols-2">
        <label className="field sm:col-span-2">Store name<input name="store_name" className="input" required defaultValue={s?.store_name} /></label>
        <label className="field sm:col-span-2">Announcement<input name="announcement" className="input" defaultValue={s?.announcement} /><small>Shown in a bar above the store. Blank hides it.</small></label>
        <label className="field">Support email<input name="support_email" type="email" className="input" defaultValue={s?.support_email} /></label>
        <label className="field">Support phone<input name="support_phone" className="input" defaultValue={s?.support_phone} /></label>
        <label className="field sm:col-span-2">Business name and address<textarea name="business_address" className="input" defaultValue={s?.business_address} /><small>Shown in the footer and on the contact page.</small></label>
      </ActionForm>
      <section className="grid gap-4">
        <h2>Categories</h2>
        {categories?.map((c) => (
          <div key={c.id} className="panel flex flex-wrap items-end gap-4">
            <ActionForm action={saveCategory.bind(null, c.id)} submit="Save" plain className="flex grow flex-wrap items-end gap-3">
              <label className="field grow">Name<input name="name" className="input" required defaultValue={c.name} /></label>
              <label className="field w-24">Place<input name="position" inputMode="numeric" className="input" defaultValue={c.position} /></label>
            </ActionForm>
            <ActionForm action={removeCategory.bind(null, c.id)} submit="Remove" danger confirm={`Remove ${c.name}? Its products stay in the store without a category.`} className="contents" />
          </div>
        ))}
        <ActionForm action={saveCategory.bind(null, null)} submit="Add category" resets className="panel flex flex-wrap items-end gap-3">
          <label className="field grow">New category<input name="name" className="input" required /></label>
          <label className="field w-24">Place<input name="position" inputMode="numeric" className="input" defaultValue={categories?.length ?? 0} /></label>
        </ActionForm>
      </section>
    </div>
  );
}

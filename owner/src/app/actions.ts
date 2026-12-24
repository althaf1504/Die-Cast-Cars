"use server";
import { TRUCKS, truckNow, USUAL } from "@shared/trucks";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { FormState } from "@shared/action-form";
import { fromLocalInput } from "@shared/format";
import { sessionDb } from "@shared/supabase/session";
import { adminDb } from "@/lib/admin";
import { storeUrl } from "@/lib/store-url";

// Each action signs in as the admin, so the database refuses anyone who is not one.

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const flag = (form: FormData, name: string) => form.get(name) === "on";
/** Blank becomes null, so optional limits stay unlimited. */
function whole(form: FormData, name: string) {
  const value = text(form, name);
  if (!value) return null;
  if (!/^\d{1,9}$/.test(value)) throw new Invalid("Use whole numbers without symbols.");
  return Number(value);
}
function paise(form: FormData, name: string) {
  const value = text(form, name).replace(/,/g, "");
  if (!value) return null;
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value)) throw new Invalid("Enter prices in rupees, such as 499 or 499.50.");
  return Math.round(Number(value) * 100);
}
const slugify = (value: string) =>
  value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "item";

class Invalid extends Error {}
type DbError = { code?: string; message: string } | null;
const RULES: Record<string, string> = {
  launch_has_stock: "A drop sells only the units you have. Turn off “Keep selling at zero stock”, or clear “Goes on sale at”.",
  products_length_mm_check: "Enter the length in millimetres, from 5 to 5000.",
  sale_window: "The discount must end after it starts.",
  products_sku_key: "Another product already uses that item code.",
  coupons_code_key: "That coupon code already exists.",
  coupons_code_check: "Coupon codes use 3 to 30 letters, numbers, dashes or underscores.",
  categories_slug_key: "A category with that name already exists.",
  policies_pkey: "A page with that title already exists.",
  coupons_coupon_id_fkey: "This coupon has been used on orders. Turn it off instead.",
  orders_coupon_id_fkey: "This coupon has been used on orders. Turn it off instead.",
  product_sourcing_supplier_url_check: "Supplier links start with https://",
  orders_tracking_url_check: "Tracking links start with https://",
};
function check(error: DbError) {
  if (!error) return;
  const rule = Object.keys(RULES).find((name) => error.message.includes(name));
  if (rule) throw new Invalid(RULES[rule]);
  if (error.code === "P0001") throw new Invalid(error.message);
  if (error.code === "23514") throw new Invalid("One of the values is not allowed. Check the numbers and dates.");
  throw new Error(error.message);
}
async function run(work: () => Promise<unknown>): Promise<FormState> {
  try {
    await work();
  } catch (e) {
    if (e instanceof Invalid) return { error: e.message };
    console.error("admin action", e);
    return { error: "That did not save. Try again in a minute." };
  }
  revalidatePath("/", "layout");
  return { done: true };
}
function percent(form: FormData) {
  const value = whole(form, "discount_percent") ?? 0;
  if (value > 100) throw new Invalid("A discount is between 0 and 100 percent.");
  return value;
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const db = await sessionDb();
  const { error } = await db.auth.signInWithPassword({ email: text(form, "email"), password: String(form.get("password") ?? "") });
  if (error) return { error: error.code === "email_not_confirmed" ? "Confirm your email first." : "That email and password do not match." };
  const { data: isAdmin } = await db.rpc("is_admin");
  if (!isAdmin) {
    await db.auth.signOut();
    return { error: "This login is not allowed to manage the store." };
  }
  redirect("/");
}
export async function signOut() {
  await (await sessionDb()).auth.signOut();
  redirect("/login");
}

// ---------------------------------------------------------------- products

export async function saveProduct(id: number | null, _: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  let created: number | undefined;
  // "night racers" joins an existing "Night Racers" instead of starting a second series.
  const sameSpelling = async (series: string) => {
    if (!series) return "";
    const { data } = await db.from("products").select("series").ilike("series", series.replace(/[\\%_]/g, "\\$&")).limit(1).maybeSingle();
    return data?.series ?? series;
  };
  const result = await run(async () => {
    const name = text(form, "name");
    const price = paise(form, "price");
    if (!name || !price) throw new Invalid("Enter a name and a price.");
    const values = {
      name, price,
      sku: text(form, "sku") || `P-${randomBytes(3).toString("hex").toUpperCase()}`,
      length_mm: whole(form, "length_mm"), series: await sameSpelling(text(form, "series")), launch_at: fromLocalInput(text(form, "launch_at")),
      brand: text(form, "brand"), scale: text(form, "scale"), description: text(form, "description"),
      category_id: whole(form, "category_id"), discount_percent: percent(form),
      sale_starts_at: fromLocalInput(text(form, "sale_starts_at")), sale_ends_at: fromLocalInput(text(form, "sale_ends_at")),
      sell_without_stock: flag(form, "sell_without_stock"), featured: flag(form, "featured"),
      status: text(form, "status") || "draft",
      ...(form.has("accent") && text(form, "accent") !== text(form, "accent_before") && { accent: text(form, "accent") }),
    };
    const stock = whole(form, "stock") ?? 0;
    let productId = id;
    if (id) {
      // Orders may have changed the stock while this page was open, so only write it when it was edited.
      const stockEdited = stock !== whole(form, "stock_before");
      check((await db.from("products").update({ ...values, ...(stockEdited && { stock }) }).eq("id", id)).error);
    } else {
      const slug = slugify(name);
      const insert = (s: string) => db.from("products").insert({ ...values, stock, slug: s }).select("id").single();
      let saved = await insert(slug);
      if (saved.error?.message.includes("products_slug_key")) saved = await insert(`${slug}-${randomBytes(2).toString("hex")}`);
      check(saved.error);
      productId = created = saved.data!.id;
    }
    check((await db.from("product_sourcing").upsert({
      product_id: productId!, supplier_name: text(form, "supplier_name"), supplier_url: text(form, "supplier_url"),
      cost: paise(form, "cost"), notes: text(form, "supplier_notes"),
    })).error);
  });
  if (created) redirect(`/products/${created}${result.error ? "?partial=1" : ""}`);
  return result;
}

/** `before` is what the owner was looking at. If an order has changed it since, nothing is overwritten. */
export async function setStock(id: number, before: number, to: number): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    if (!Number.isInteger(to) || to < 0 || to > 999999) throw new Invalid("Enter a whole number.");
    const { data, error } = await db.from("products").update({ stock: to }).eq("id", id).eq("stock", before).select("id");
    check(error);
    if (!data?.length) {
      revalidatePath("/products");
      throw new Invalid("An order just changed this number. Check it and try again.");
    }
  });
}
export async function applyDiscount(_: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    const ids = form.getAll("product").map(Number).filter(Number.isSafeInteger);
    if (!ids.length) throw new Invalid("Tick at least one product.");
    if (!text(form, "discount_percent")) throw new Invalid("Enter a discount from 0 to 100.");
    // A discount set here starts now and runs until it is changed.
    check((await db.from("products").update({ discount_percent: percent(form), sale_starts_at: null, sale_ends_at: null }).in("id", ids)).error);
  });
}

type NewMedia = { path: string; kind: "image" | "video"; plain?: boolean; accent?: string };
export async function addMedia(productId: number, { path, kind, plain, accent }: NewMedia): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    const { data: last } = await db.from("product_images").select("position").eq("product_id", productId)
      .order("position", { ascending: false }).limit(1).maybeSingle();
    const { publicUrl } = db.storage.from(kind === "video" ? "product-videos" : "product-images").getPublicUrl(path).data;
    check((await db.from("product_images").insert({ product_id: productId, url: publicUrl, kind, plain: plain === true, position: (last?.position ?? -1) + 1 })).error);
    // The first photo decides the colour the store lights up in, unless one is already set.
    if (accent) check((await db.from("products").update({ accent }).eq("id", productId).eq("accent", "")).error);
  });
}
export async function describePhoto(id: number, _: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => check((await db.from("product_images").update({ alt: text(form, "alt") }).eq("id", id)).error));
}
/** The file itself stays, because past orders still show it. */
export async function removePhoto(id: number): Promise<FormState> {
  const db = await adminDb();
  return run(async () => check((await db.from("product_images").delete().eq("id", id)).error));
}
export async function makeMainPhoto(productId: number, id: number): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    const { data: first } = await db.from("product_images").select("position").eq("product_id", productId).order("position").limit(1).single();
    check((await db.from("product_images").update({ position: first!.position - 1 }).eq("id", id)).error);
  });
}

// ---------------------------------------------------------------- orders

export async function updateOrder(id: number, status: string, _: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    check((await db.rpc("admin_update_order", {
      p_id: id, p_status: status, p_note: text(form, "note"), p_courier: text(form, "courier"),
      p_tracking_number: text(form, "tracking_number"), p_tracking_url: text(form, "tracking_url"), p_restock: flag(form, "restock"),
    })).error);
    // The store holds the mail key, so it sends the email. If it cannot be reached now, it does so with its next one.
    if (status === "shipped") after(() => fetch(storeUrl("/api/emails"), { method: "POST", signal: AbortSignal.timeout(20_000) }).catch((e) => console.error("order email", e)));
  });
}
export async function addOrderEvent(id: number, _: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => check((await db.rpc("admin_add_event", { p_id: id, p_note: text(form, "note") })).error));
}
export async function markRefunded(id: number): Promise<FormState> {
  const db = await adminDb();
  return run(async () => check((await db.rpc("admin_mark_refunded", { p_id: id })).error));
}
export async function saveOrderNote(id: number, _: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => check((await db.from("orders").update({ admin_note: text(form, "admin_note") }).eq("id", id)).error));
}
export async function markSourced(itemIds: number[]): Promise<FormState> {
  const db = await adminDb();
  return run(async () => check((await db.rpc("admin_mark_sourced", { p_item_ids: itemIds })).error));
}

// ---------------------------------------------------------------- coupons, delivery, pages, reviews, settings

export async function saveCoupon(id: number | null, _: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    const kind = text(form, "kind");
    const values = {
      code: text(form, "code").toUpperCase(), kind,
      value: (kind === "percent" ? whole(form, "value") : kind === "fixed" ? paise(form, "value") : 0) ?? 0,
      min_subtotal: paise(form, "min_subtotal") ?? 0, max_discount: kind === "percent" ? paise(form, "max_discount") : null,
      starts_at: fromLocalInput(text(form, "starts_at")), ends_at: fromLocalInput(text(form, "ends_at")),
      usage_limit: whole(form, "usage_limit"), per_customer_limit: whole(form, "per_customer_limit"), active: flag(form, "active"),
    };
    if (kind === "percent" && (values.value < 1 || values.value > 100)) throw new Invalid("A percentage is between 1 and 100.");
    if (kind === "fixed" && !values.value) throw new Invalid("Enter how many rupees to take off.");
    check((id ? await db.from("coupons").update(values).eq("id", id) : await db.from("coupons").insert(values)).error);
  });
}
export async function saveDelivery(id: number | null, _: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    const min_days = whole(form, "min_days") ?? 0, max_days = whole(form, "max_days") ?? 0;
    if (!text(form, "name")) throw new Invalid("Give this delivery option a name.");
    if (max_days < min_days) throw new Invalid("The longest time cannot be shorter than the quickest.");
    const values = {
      name: text(form, "name"), description: text(form, "description"), price: paise(form, "price") ?? 0,
      free_above: paise(form, "free_above"), min_days, max_days, position: whole(form, "position") ?? 0, active: flag(form, "active"), by_pin: flag(form, "by_pin"),
    };
    check((id ? await db.from("delivery_methods").update(values).eq("id", id) : await db.from("delivery_methods").insert(values)).error);
  });
}
export async function saveZone(id: number, _: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    const min_days = whole(form, "min_days") ?? 0, max_days = whole(form, "max_days") ?? 0, prefixes = text(form, "prefixes").split(/[\s,]+/).filter(Boolean);
    if (!text(form, "name")) throw new Invalid("Give this place a name.");
    if (max_days < min_days) throw new Invalid("The longest time cannot be shorter than the quickest.");
    if (max_days > 90) throw new Invalid("Use 90 days or fewer.");
    if (form.has("prefixes") && (!prefixes.length || prefixes.some((p) => !/^[1-9]\d{0,5}$/.test(p)))) throw new Invalid("List the first digits of the PIN codes, such as 380, 3823.");
    check((await db.from("delivery_zones").update({ name: text(form, "name"), min_days, max_days, ...(prefixes.length && { prefixes }) }).eq("id", id)).error);
  });
}
export async function saveSupplierDays(_: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    const supplier_days = whole(form, "supplier_days") ?? 0;
    if (supplier_days > 60) throw new Invalid("Use 60 days or fewer.");
    check((await db.from("store_settings").update({ supplier_days }).eq("id", true)).error);
  });
}

export async function saveSetDiscount(_: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    const set_discount = whole(form, "set_discount") ?? 0;
    if (set_discount > 90) throw new Invalid("Use 90 percent or less.");
    check((await db.from("store_settings").update({ set_discount }).eq("id", true)).error);
  });
}
export async function saveGift(_: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    const gift_price = paise(form, "gift_price") ?? 0;
    if (gift_price > 1000000) throw new Invalid("Use ₹10,000 or less.");
    check((await db.from("store_settings").update({ gift_on: flag(form, "gift_on"), gift_price }).eq("id", true)).error);
  });
}

// ---------------------------------------------------------------- waiting list

export async function markTold(id: number, told: boolean): Promise<FormState> {
  const db = await adminDb();
  return run(async () => check((await db.from("stock_alerts").update({ told_at: told ? new Date().toISOString() : null }).eq("id", id)).error));
}
export async function removeAlert(id: number): Promise<FormState> {
  const db = await adminDb();
  return run(async () => check((await db.from("stock_alerts").delete().eq("id", id)).error));
}

export async function savePolicy(slug: string | null, _: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    const title = text(form, "title"), body = text(form, "body"), published = flag(form, "published");
    if (!title) throw new Invalid("Give the page a title.");
    if (published && !body) throw new Invalid("Write the page before publishing it.");
    if (published && /\[[^\]]+\]/.test(body)) throw new Invalid("Replace the parts in [square brackets] before publishing.");
    const values = { title, body, published, position: whole(form, "position") ?? 0 };
    check((slug ? await db.from("policies").update(values).eq("slug", slug) : await db.from("policies").insert({ ...values, slug: slugify(title) })).error);
  });
}
export async function saveReview(id: number, _: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => check((await db.from("reviews").update({
    reply: text(form, "reply"), status: flag(form, "hidden") ? "hidden" : "published",
  }).eq("id", id)).error));
}
export async function saveSettings(_: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    if (!text(form, "store_name")) throw new Invalid("Enter a store name.");
    check((await db.from("store_settings").update({
      store_name: text(form, "store_name"), announcement: text(form, "announcement"), support_email: text(form, "support_email"),
      support_phone: text(form, "support_phone"), business_address: text(form, "business_address"),
    }).eq("id", true)).error);
  });
}
export async function saveTruck(_: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    const truck = text(form, "truck"), until = text(form, "truck_until");
    if (!TRUCKS.some((t) => t.id === truck)) throw new Invalid("Pick a truck.");
    const truck_coupon_id = whole(form, "truck_coupon_id");
    const truck_until = truck === USUAL || !until ? null : until;
    if (truck_until && truckNow({ truck, truck_until }).id !== truck) throw new Invalid("Pick a last day that has not passed.");
    check((await db.from("store_settings").update({ truck, truck_until, truck_coupon_id }).eq("id", true)).error);
  });
}
export async function saveCategory(id: number | null, _: FormState, form: FormData): Promise<FormState> {
  const db = await adminDb();
  return run(async () => {
    const name = text(form, "name"), position = whole(form, "position") ?? 0;
    if (!name) throw new Invalid("Enter a category name.");
    check((id ? await db.from("categories").update({ name, position }).eq("id", id) : await db.from("categories").insert({ name, position, slug: slugify(name) })).error);
  });
}
export async function removeCategory(id: number): Promise<FormState> {
  const db = await adminDb();
  return run(async () => check((await db.from("categories").delete().eq("id", id)).error));
}

import "server-only";
import { cache } from "react";
import type { Media } from "@shared/photo";
import { truckNow } from "@shared/trucks";
import { publicDb } from "./supabase/public";
import type { TruckOffer } from "./types";

const CARD = "id, slug, name, brand, scale, price, current_price, stock, sell_without_stock, launch_at, accent, product_images(url, alt, position, kind, plain)";

function must<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}

export const getSettings = cache(async () => must(await publicDb().from("store_settings").select("*").single()));
export const getCategories = cache(async () => must(await publicDb().from("categories").select("*").order("position").order("name")));
export const getPolicies = cache(async () =>
  must(await publicDb().from("policies").select("slug, title").eq("published", true).order("position")));

async function withRatings<T extends { id: number }>(products: T[]) {
  if (!products.length) return [];
  const ratings = must(await publicDb().from("product_ratings").select("*").in("product_id", products.map((p) => p.id)));
  const byId = new Map(ratings.map((r) => [r.product_id, r]));
  return products.map((p) => ({ ...p, rating: byId.get(p.id) ?? null }));
}

export type Filters = { q?: string; category?: string; sort?: string; page?: number; offers?: boolean };
export const PAGE_SIZE = 24;

export async function listProducts({ q, category, sort, page = 1, offers }: Filters) {
  let query = publicDb()
    .from("products")
    .select(category ? `${CARD}, categories!inner(slug)` : CARD, { count: "exact" })
    .eq("status", "active");
  if (category) query = query.eq("categories.slug", category);
  for (const word of (q ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6)) {
    query = query.ilike("search", `%${word.replace(/[\\%_]/g, "\\$&")}%`);
  }
  if (offers) {
    const now = new Date().toISOString();
    query = query.gt("discount_percent", 0)
      .or(`sale_starts_at.is.null,sale_starts_at.lte.${now}`).or(`sale_ends_at.is.null,sale_ends_at.gt.${now}`);
  }
  if (sort === "price-low") query = query.order("current_price" as "price");
  else if (sort === "price-high") query = query.order("current_price" as "price", { ascending: false });
  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
    .overrideTypes<ProductRow[], { merge: false }>();
  // Asking for a page past the end is an empty page, not a failure.
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  return { products: await withRatings(data ?? []), count: count ?? 0 };
}

type ProductRow = {
  id: number; slug: string; name: string; brand: string; scale: string; price: number; current_price: number;
  stock: number; sell_without_stock: boolean; launch_at: string | null; accent: string; product_images: Media[];
};
export type ProductCard = ProductRow & { rating: { average: number | null; count: number | null } | null };

export async function getFeatured(): Promise<ProductCard[]> {
  const { data, error } = await publicDb().from("products").select(CARD).eq("status", "active").eq("featured", true)
    .order("created_at", { ascending: false }).limit(5).overrideTypes<ProductRow[], { merge: false }>();
  if (error) throw new Error(error.message);
  return withRatings(data ?? []);
}

/** The next cars to launch, soonest first. */
export async function getDrops(): Promise<ProductCard[]> {
  const { data, error } = await publicDb().from("products").select(CARD).eq("status", "active").gt("launch_at", new Date().toISOString())
    .order("launch_at").limit(2).overrideTypes<ProductRow[], { merge: false }>();
  if (error) throw new Error(error.message);
  return withRatings(data ?? []);
}

/** The delivery option chosen by default. */
export const getDelivery = cache(async () => {
  const { data, error } = await publicDb().from("delivery_methods").select("name, price, free_above").eq("active", true)
    .order("position").order("id").limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
});

/** One product to stand for each category that has something to show. */
export async function getLanes() {
  const { data, error } = await publicDb().from("categories")
    .select(`id, name, slug, products(${CARD})`).eq("products.status", "active")
    .order("position").order("created_at", { referencedTable: "products", ascending: false }).limit(1, { referencedTable: "products" })
    .overrideTypes<{ id: number; name: string; slug: string; products: ProductRow[] }[], { merge: false }>();
  if (error) throw new Error(error.message);
  return data.filter((c) => c.products.length);
}

export const getProduct = cache(async (slug: string) => {
  const { data, error } = await publicDb().from("products")
    .select(`${CARD}, description, sku, series, length_mm, sale_ends_at, categories(name, slug)`)
    .eq("slug", slug).eq("status", "active").maybeSingle()
    .overrideTypes<ProductRow & { description: string; sku: string; series: string; length_mm: number | null; sale_ends_at: string | null; categories: { name: string; slug: string } | null }, { merge: false }>();
  if (error) throw new Error(error.message);
  return data ? (await withRatings([data]))[0] : null;
});

export async function getReviews(productId: number) {
  return must(await publicDb().from("reviews").select("id, rating, title, body, display_name, reply, created_at")
    .eq("product_id", productId).order("created_at", { ascending: false }).limit(50));
}

export async function getLatestReviews() {
  return must(await publicDb().from("reviews").select("id, rating, title, body, display_name, products(name, slug)")
    .neq("body", "").order("created_at", { ascending: false }).limit(3));
}

/** Every car of a series that is on sale. Empty when they cannot all be bought, or when full sets save nothing. */
export async function getSet(series: string) {
  if (!series || !(await getSettings()).set_discount) return [];
  const { data, error } = await publicDb().from("products").select(CARD).eq("status", "active")
    .ilike("series", series.replace(/[\\%_]/g, "\\$&")).or(`launch_at.is.null,launch_at.lte.${new Date().toISOString()}`)
    .order("id").limit(50).overrideTypes<ProductRow[], { merge: false }>();
  if (error) throw new Error(error.message);
  return data.length > 1 && data.every((p) => p.stock > 0 || p.sell_without_stock) ? data : [];
}

/** The offer on the tow truck. It leaves with the truck it was put on. */
export const getTruckOffer = cache(async () => {
  const settings = await getSettings();
  if (!settings.truck_coupon_id || truckNow(settings).id !== settings.truck) return null;
  return (await publicDb().rpc("truck_offer")).data as TruckOffer | null;
});

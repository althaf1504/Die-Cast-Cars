import "server-only";
import { cache } from "react";
import { publicDb } from "./supabase/public";

const CARD = "id, slug, name, brand, scale, price, current_price, stock, sell_without_stock, product_images(url, alt, position)";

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

export type Filters = { q?: string; category?: string; sort?: string; page?: number };
export const PAGE_SIZE = 24;

export async function listProducts({ q, category, sort, page = 1 }: Filters) {
  let query = publicDb()
    .from("products")
    .select(category ? `${CARD}, categories!inner(slug)` : CARD, { count: "exact" })
    .eq("status", "active");
  if (category) query = query.eq("categories.slug", category);
  for (const word of (q ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6)) {
    query = query.ilike("search", `%${word.replace(/[\\%_]/g, "\\$&")}%`);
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
  stock: number; sell_without_stock: boolean; product_images: { url: string; alt: string; position: number }[];
};
export type ProductCard = ProductRow & { rating: { average: number | null; count: number | null } | null };

export async function getFeatured(): Promise<ProductCard[]> {
  const { data, error } = await publicDb().from("products").select(CARD).eq("status", "active").eq("featured", true)
    .order("updated_at", { ascending: false }).limit(1).overrideTypes<ProductRow[], { merge: false }>();
  if (error) throw new Error(error.message);
  return withRatings(data ?? []);
}

export const getProduct = cache(async (slug: string) => {
  const { data, error } = await publicDb().from("products")
    .select(`${CARD}, description, sku, sale_ends_at, categories(name, slug)`)
    .eq("slug", slug).eq("status", "active").maybeSingle()
    .overrideTypes<ProductRow & { description: string; sku: string; sale_ends_at: string | null; categories: { name: string; slug: string } | null }, { merge: false }>();
  if (error) throw new Error(error.message);
  return data ? (await withRatings([data]))[0] : null;
});

export async function getReviews(productId: number) {
  return must(await publicDb().from("reviews").select("id, rating, title, body, display_name, reply, created_at")
    .eq("product_id", productId).order("created_at", { ascending: false }).limit(50));
}

import "server-only";
import { cache } from "react";
import { LOW_STOCK } from "@shared/format";
import { adminDb } from "./admin";

/** Products on sale that ran out or are about to. Ones sold without stock are on the buying list instead. */
export const getRestock = cache(async () => {
  const db = await adminDb();
  const { data, error } = await db.from("products")
    .select("id, name, sku, stock, product_images(url, alt, position, kind, plain), product_sourcing(supplier_name, supplier_url)")
    .eq("status", "active").eq("sell_without_stock", false).lt("stock", LOW_STOCK).order("stock").order("name").limit(500);
  if (error) throw new Error(error.message);
  return { soldOut: data.filter((p) => p.stock < 1), low: data.filter((p) => p.stock > 0) };
});

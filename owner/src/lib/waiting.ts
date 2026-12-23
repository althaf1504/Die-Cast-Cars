import "server-only";
import { cache } from "react";
import { adminDb } from "./admin";

/** Cars people asked to be told about, most wanted first. `ready` ones can be bought now. */
export const getWaiting = cache(async () => {
  const { data, error } = await (await adminDb()).from("waiting_counts").select("*").order("people", { ascending: false }).order("name");
  if (error) throw new Error(error.message);
  return data.map((w) => ({ ...w, product_id: w.product_id!, people: w.people ?? 0 }));
});

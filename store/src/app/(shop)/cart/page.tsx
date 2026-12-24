import type { Metadata } from "next";
import { getTruckOffer } from "@/lib/catalog";
import { CartView } from "./cart-view";

export const metadata: Metadata = { title: "Cart" };
export default async function CartPage() {
  return <CartView offer={await getTruckOffer()} />;
}

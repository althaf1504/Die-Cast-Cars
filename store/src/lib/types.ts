export type QuoteItem = {
  product_id: number; name: string; sku: string; slug: string; image_url: string | null;
  unit_price: number; quantity: number;
};
/** A series the cart has started. `saving` counts once nothing is missing. */
export type CarSet = {
  series: string; complete: boolean; saving: number;
  missing: { product_id: number; name: string; slug: string; unit_price: number; image_url: string | null }[];
};
export type TruckOffer = { code: string; kind: string; value: number; min_subtotal: number; max_discount: number | null };
export type Quote = {
  items: QuoteItem[]; subtotal: number; discount: number; delivery_fee: number; total: number;
  set_discount: number; sets: CarSet[]; coupon_unused: string | null; gift: boolean; gift_fee: number;
  free_above: number | null; coupon_code: string | null; delivery_method_id: number; delivery_name: string; min_days: number; max_days: number;
};
export type OrderView = {
  number: string; token: string; status: string; payment_status: string; saved: boolean;
  customer_name: string; email: string; phone: string;
  address_line1: string; address_line2: string; city: string; state: string; postal_code: string;
  subtotal: number; discount: number; delivery_fee: number; total: number; coupon_code: string | null;
  set_discount: number; gift: boolean; gift_fee: number; gift_note: string;
  delivery_name: string; min_days: number; max_days: number;
  courier: string; tracking_number: string; tracking_url: string;
  created_at: string; delivered_at: string | null;
  items: {
    id: number; name: string; slug: string; image_url: string | null; plain: boolean; unit_price: number; quantity: number;
    review: { rating: number; title: string; body: string } | null;
  }[];
  events: { status: string | null; note: string; at: string }[];
};
export type MyOrder = {
  number: string; token: string; status: string; payment_status: string; total: number; created_at: string;
  items: { name: string; image_url: string | null; quantity: number }[];
};
export type GarageCar = {
  id: number; name: string; slug: string; series: string; accent: string; on_sale: boolean;
  price: number; soon: boolean; can_buy: boolean;
  quantity: number; since: string | null; photo: { url: string; plain: boolean } | null;
};

const rupees = (digits: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: digits, maximumFractionDigits: digits });
const whole = rupees(0), exact = rupees(2);

/** Prices are stored in paise. Shows ₹499, or ₹499.50 when there are paise. */
export const money = (paise: number) => (paise % 100 ? exact : whole).format(paise / 100);

const TZ = "Asia/Kolkata";
export const date = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });

/** For <input type="datetime-local">, which has no time zone of its own. The admin works in India time. */
export const toLocalInput = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 5.5 * 36e5).toISOString().slice(0, 16) : "";
export const fromLocalInput = (value: string) => (value ? new Date(`${value}:00+05:30`).toISOString() : null);

export const STATUS: Record<string, string> = {
  pending_payment: "Waiting for payment",
  confirmed: "Confirmed",
  processing: "Being packed",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  returned: "Returned",
};
export const PAYMENT: Record<string, string> = {
  unpaid: "Unpaid",
  paid: "Paid",
  refund_due: "Refund due",
  refunded: "Refunded",
  void: "Not charged",
};

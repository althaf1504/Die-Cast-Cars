const rupees = (digits: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: digits, maximumFractionDigits: digits });
const whole = rupees(0), exact = rupees(2);

/** Prices are stored in paise. Shows ₹499, or ₹499.50 when there are paise. */
export const money = (paise: number) => (paise % 100 ? exact : whole).format(paise / 100);

/** "10% off", "₹100 off" or "Free delivery". */
export const offerText = ({ kind, value }: { kind: string; value: number }) =>
  kind === "percent" ? `${value}% off` : kind === "fixed" ? `${money(value)} off` : "Free delivery";

/** What a full set saves: whole rupees, rounded down, as the database counts it. */
export const setSaving = (paise: number, percent: number) => Math.floor((paise * percent) / 10000) * 100;

export const percentOff = (price: number, current: number) => (current < price ? Math.round((1 - current / price) * 100) : 0);

const TZ = "Asia/Kolkata";
export const date = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });

/** Counts whole days from now or from a given time, so "3 to 5 days" from Monday is "Thu, 31 Dec to Sat, 2 Jan". */
export function arrival(min: number, max: number, from: string | number = Date.now()) {
  const day = (n: number) => new Date(new Date(from).getTime() + n * 864e5).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
  return min === max ? day(min) : `${day(min)} to ${day(max)}`;
}
/** True until the moment a launch happens. */
export const notYet = (iso: string | null) => !!iso && new Date(iso).getTime() > Date.now();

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

/** Below this many, shoppers see how many are left and the owner is told to restock. */
export const LOW_STOCK = 10;

const FALLBACK_ACCENT = "#1f3bff";
export const accentOf = (accent: string) => accent || FALLBACK_ACCENT;
/** Ink or white, whichever reads better on the colour. */
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(accentOf(hex).slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2 ? "#14123a" : "#ffffff";
}

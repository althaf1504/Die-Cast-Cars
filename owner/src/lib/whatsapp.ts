import { money } from "@shared/format";

type Order = {
  number: string; status: string; payment_status: string; customer_name: string; total: number | null;
  courier: string; tracking_number: string; tracking_url: string;
};

/** What to tell the customer at each step. A later automatic sender can reuse this wording. */
export function whatsappMessage(o: Order, orderUrl: string, storeName: string) {
  const parcel = [o.courier && `Courier: ${o.courier}`, o.tracking_number && `Tracking number: ${o.tracking_number}`, o.tracking_url].filter(Boolean).join("\n");
  const news: Record<string, string> = {
    pending_payment: `Your order ${o.number} is waiting for payment of ${money(o.total ?? 0)}. You can finish it here:`,
    confirmed: `Thank you! Your order ${o.number} for ${money(o.total ?? 0)} is confirmed. Follow it here:`,
    processing: `We are packing your order ${o.number} now. Follow it here:`,
    shipped: `Your order ${o.number} is on its way!${parcel && `\n${parcel}\n`}\nFollow it here:`,
    out_for_delivery: `Your order ${o.number} is out for delivery today. Please keep your phone close. Details:`,
    delivered: `Your order ${o.number} was delivered. We hope you love it! You can review it here:`,
    cancelled: `Your order ${o.number} was cancelled.${o.payment_status === "refund_due" ? " Your refund is being arranged." : ""} Details:`,
    returned: `We have recorded the return of your order ${o.number}.${o.payment_status === "refund_due" ? " Your refund is being arranged." : ""} Details:`,
  };
  return `Hi ${o.customer_name.split(" ")[0]}, this is ${storeName}.\n${news[o.status]}\n${orderUrl}`;
}

/** For people who asked to be told when a car can be bought. */
export const availableMessage = (product: string, productUrl: string, storeName: string) =>
  `Hi, this is ${storeName}.\nYou asked us to tell you about the ${product}. You can buy it now:\n${productUrl}`;

/** Opens a chat with the message typed in. WhatsApp wants the number as digits only, with the country code. */
export const whatsappLink = (phone: string, message: string) =>
  `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;

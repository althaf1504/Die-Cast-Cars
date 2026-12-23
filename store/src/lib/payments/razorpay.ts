import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentProvider } from "./types";

const API = process.env.RAZORPAY_API_URL ?? "https://api.razorpay.com/v1";

type Payment = { id: string; order_id: string; amount: number; currency: string; status: string };

function signed(message: string, secret: string, signature: string) {
  const expected = Buffer.from(createHmac("sha256", secret).update(message).digest("hex"));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function razorpay(keyId: string, keySecret: string, webhookSecret?: string): PaymentProvider {
  async function call<T>(path: string, body?: object): Promise<T> {
    const response = await fetch(`${API}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: body && JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`Razorpay ${path.split("/")[1]} failed: ${response.status} ${await response.text()}`);
    return response.json();
  }

  return {
    name: "razorpay",

    async createOrder({ amount, receipt }) {
      return (await call<{ id: string }>("/orders", { amount, currency: "INR", receipt })).id;
    },

    async verifyReturn({ orderId, paymentId, signature }) {
      if (!signed(`${orderId}|${paymentId}`, keySecret, signature)) return null;
      let payment = await call<Payment>(`/payments/${encodeURIComponent(paymentId)}`);
      // An authorised payment that is never captured goes back to the customer.
      if (payment.status === "authorized") {
        payment = await call<Payment>(`/payments/${encodeURIComponent(paymentId)}/capture`, {
          amount: payment.amount,
          currency: payment.currency,
        });
      }
      if (payment.status !== "captured" || payment.order_id !== orderId || payment.currency !== "INR") return null;
      return { orderId, paymentId, amount: payment.amount };
    },

    readWebhook(body, headers) {
      if (!webhookSecret || !signed(body, webhookSecret, headers.get("x-razorpay-signature") ?? "")) {
        throw new Error("Bad webhook signature");
      }
      const message = JSON.parse(body) as { event: string; payload?: { payment?: { entity: Payment } } };
      const payment = message.payload?.payment?.entity;
      if (!["payment.captured", "order.paid"].includes(message.event) || !payment?.order_id) return null;
      return { orderId: payment.order_id, paymentId: payment.id, amount: payment.amount };
    },
  };
}

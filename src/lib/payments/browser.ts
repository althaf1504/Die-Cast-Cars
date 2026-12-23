"use client";
import { completePayment, preparePayment } from "@/app/actions";

type Result = { razorpay_payment_id: string; razorpay_signature: string };
declare global {
  interface Window { Razorpay?: new (options: object) => { open(): void } }
}

const loadScript = () =>
  new Promise<void>((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); reject(new Error("blocked")); };
    document.head.append(script);
  });

/** Opens the payment window. Resolves with an error message, or undefined once paid or closed. */
export async function pay(token: string): Promise<string | undefined> {
  const [{ payment, error }, loaded] = await Promise.all([preparePayment(token), loadScript().then(() => true, () => false)]);
  if (!payment) return error;
  if (!loaded) return "The payment window could not load. Check your connection or ad blocker and try again.";
  return new Promise((resolve) => {
    new window.Razorpay!({
      key: payment.key, order_id: payment.orderId, amount: payment.amount, currency: "INR", name: payment.storeName,
      prefill: { name: payment.name, email: payment.email, contact: payment.phone },
      theme: { color: "#0b4fa8" },
      handler: (r: Result) =>
        completePayment(token, r.razorpay_payment_id, r.razorpay_signature).then(
          (result) => resolve(result.error),
          () => resolve("We could not confirm the payment yet. This page will update once it arrives."),
        ),
      modal: { ondismiss: () => resolve(undefined) },
    }).open();
  });
}

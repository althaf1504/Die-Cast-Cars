import "server-only";
import { razorpay } from "./razorpay";
import type { PaymentProvider } from "./types";

/** null until the keys are set, which keeps checkout closed. */
export function paymentProvider(): PaymentProvider | null {
  const { RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: secret, RAZORPAY_WEBHOOK_SECRET: webhook } = process.env;
  return id && secret && process.env.SUPABASE_SECRET_KEY ? razorpay(id, secret, webhook) : null;
}

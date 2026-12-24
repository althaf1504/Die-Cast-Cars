import { after } from "next/server";
import { sendOrderEmails } from "@/lib/email";
import { paymentProvider } from "@/lib/payments";
import { secretDb } from "@/lib/supabase/secret";

/** Confirms payments even when the shopper closes the browser before returning to the store. */
export async function POST(request: Request) {
  const provider = paymentProvider();
  if (!provider) return new Response("Payments are not set up", { status: 503 });

  let paid;
  try {
    paid = provider.readWebhook(await request.text(), request.headers);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }
  if (!paid) return new Response("Nothing to do");

  const { error } = await secretDb().rpc("confirm_payment", {
    p_provider: provider.name, p_provider_order_id: paid.orderId, p_payment_id: paid.paymentId, p_amount: paid.amount,
  });
  if (error?.message === "Unknown payment.") return new Response("Not an order of this store");
  if (error) {
    console.error("webhook", error);
    return new Response("Try again", { status: 500 }); // Razorpay sends it again
  }
  after(sendOrderEmails);
  return new Response("OK");
}

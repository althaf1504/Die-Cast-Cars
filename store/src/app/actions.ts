"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import type { FormState } from "@shared/action-form";
import { getSettings } from "@/lib/catalog";
import { Address, Phone } from "@/lib/details";
import { sendOrderEmails } from "@/lib/email";
import { paymentProvider } from "@/lib/payments";
import { publicDb } from "@/lib/supabase/public";
import { secretDb } from "@/lib/supabase/secret";
import { sessionDb } from "@shared/supabase/session";
import type { Quote } from "@/lib/types";

/** The database words these messages for shoppers. Anything else is a fault to log, not to show. */
function shopperMessage(error: { code?: string; message: string }) {
  if (error.code === "P0001") return error.message;
  console.error("checkout", error);
  return "Something went wrong on our side. Try again in a minute.";
}

const Basket = z.object({
  items: z.array(z.object({ product_id: z.int().positive(), quantity: z.int().min(1).max(20) })).min(1).max(50),
  coupon_code: z.string().max(40).optional(),
  delivery_method_id: z.int().positive().optional(),
  postal_code: z.string().regex(/^[1-9]\d{5}$/).optional(),
  gift: z.boolean().optional(),
});

export async function getQuote(input: z.input<typeof Basket>): Promise<{ quote?: Quote; error?: string }> {
  const basket = Basket.safeParse(input);
  if (!basket.success) return { error: "Your cart could not be read. Remove the items and add them again." };
  // Signed in, because a set may be finished with cars the shopper already has.
  const { data, error } = await (await sessionDb()).rpc("quote_order", { p: basket.data });
  return error ? { error: shopperMessage(error) } : { quote: data as Quote };
}

/** Days until a product reaches a PIN code, or null when that cannot be told. */
export async function estimateDelivery(pin: string, productId: number): Promise<{ min_days: number; max_days: number } | null> {
  const input = z.object({ pin: z.string().regex(/^[1-9]\d{5}$/), productId: z.int().positive() }).safeParse({ pin, productId });
  if (!input.success) return null;
  const { data, error } = await publicDb().rpc("delivery_estimate", { p_pin: input.data.pin, p_product_id: input.data.productId });
  if (error) console.error("delivery estimate", error);
  return data as { min_days: number; max_days: number } | null;
}

export async function askForAlert(productId: number, _: FormState, form: FormData): Promise<FormState> {
  const phone = Phone.safeParse(String(form.get("phone") ?? "")), id = z.int().positive().safeParse(productId);
  if (!phone.success || !id.success) return { error: "Enter a 10-digit Indian mobile number" };
  const { error } = await publicDb().rpc("ask_for_alert", { p_product_id: id.data, p_phone: phone.data });
  return error ? { error: shopperMessage(error) } : { done: true };
}

const Details = Address.extend({
  email: z.email("Enter a valid email address").max(254),
  whatsapp_ok: z.literal("on").optional().transform(Boolean),
  gift_note: z.string().trim().max(300, "Keep the note to 300 letters or fewer").optional(),
});
const Order = Basket.extend({ idempotency_key: z.uuid(), expected_total: z.int().nonnegative() });

export type CheckoutResult = { token?: string; total?: number; error?: string; fields?: Partial<Record<keyof z.input<typeof Details>, string>> };

export async function placeOrder(basket: z.input<typeof Order>, form: Record<string, string>): Promise<CheckoutResult> {
  if (!paymentProvider()) return { error: "Checkout is not open yet." };
  const details = Details.safeParse(form);
  if (!details.success) {
    const fields = Object.fromEntries(
      Object.entries(z.flattenError(details.error).fieldErrors).map(([key, messages]) => [key, messages?.[0]]),
    );
    return { error: "Check the highlighted fields.", fields };
  }
  const order = Order.safeParse(basket);
  if (!order.success) return { error: "Your cart could not be read. Go back to it and try again." };

  // Whose order this is comes from the login, never from the form.
  const db = await sessionDb();
  const { data: { user } } = await db.auth.getUser();
  const { data, error } = await secretDb().rpc("place_order", { p: { ...order.data, ...details.data, ...(user && { user_id: user.id }) } });
  if (error) return { error: shopperMessage(error) };
  if (user) {
    const { name, phone, whatsapp_ok, address_line1, address_line2, city, state, postal_code } = details.data;
    // The order stands even if saving these for next time fails.
    const saved = await Promise.all([
      db.from("profiles").upsert({ user_id: user.id, name, phone, whatsapp_ok }),
      form.save_address === "on" && db.from("addresses").insert({ name, phone, address_line1, address_line2, city, state, postal_code }),
    ]);
    for (const s of saved) if (s && s.error) console.error("save details", s.error);
  }
  const placed = data as { token: string; total: number };
  if (!placed.total) after(sendOrderEmails);
  return { token: placed.token, total: placed.total };
}

export type PaymentRequest = {
  key: string; orderId: string; amount: number; storeName: string; name: string; email: string; phone: string;
};

/** Safe to call again: an order keeps one provider order, however many times the shopper opens the payment window. */
export async function preparePayment(token: string): Promise<{ payment?: PaymentRequest; error?: string }> {
  const provider = paymentProvider();
  if (!provider || !z.uuid().safeParse(token).success) return { error: "Checkout is not open yet." };
  const db = secretDb();
  const find = () =>
    db.from("orders").select("number, status, total, customer_name, email, phone, payments(provider_order_id)")
      .eq("access_token", token).maybeSingle();

  const { data: order } = await find();
  if (order?.status !== "pending_payment") return { error: "This order is no longer waiting for payment." };
  let orderId = order.payments?.provider_order_id;
  if (!orderId) {
    try {
      orderId = await provider.createOrder({ amount: order.total!, receipt: order.number });
    } catch (e) {
      console.error("payment provider", e);
      return { error: "The payment service did not answer. Try again in a minute." };
    }
    const { error } = await db.rpc("start_payment", {
      p_token: token, p_provider: provider.name, p_provider_order_id: orderId, p_amount: order.total!,
    });
    if (error) {
      // Another tab got there first, so use the one it saved.
      orderId = (await find()).data?.payments?.provider_order_id;
      if (!orderId) return { error: shopperMessage(error) };
    }
  }
  return {
    payment: {
      key: process.env.RAZORPAY_KEY_ID!, orderId, amount: order.total!, storeName: (await getSettings()).store_name,
      name: order.customer_name, email: order.email, phone: order.phone,
    },
  };
}

export async function completePayment(token: string, paymentId: string, signature: string): Promise<{ error?: string }> {
  const pending = { error: "We could not confirm the payment yet. If money left your account, this page will update within a few minutes." };
  const provider = paymentProvider();
  if (!provider || !z.uuid().safeParse(token).success) return pending;
  const db = secretDb();
  const { data: order } = await db.from("orders").select("payments(provider_order_id)").eq("access_token", token).maybeSingle();
  const orderId = order?.payments?.provider_order_id;
  if (!orderId) return pending;
  try {
    const paid = await provider.verifyReturn({ orderId, paymentId, signature });
    if (!paid) return pending;
    const { error } = await db.rpc("confirm_payment", {
      p_provider: provider.name, p_provider_order_id: paid.orderId, p_payment_id: paid.paymentId, p_amount: paid.amount,
    });
    if (error) throw error;
    after(sendOrderEmails);
    return {};
  } catch (e) {
    console.error("confirm payment", e); // the webhook will confirm it instead
    return pending;
  }
}

export async function trackOrder(_: FormState, form: FormData): Promise<FormState> {
  const { data } = await publicDb().rpc("find_order", {
    p_number: String(form.get("number") ?? "").slice(0, 40), p_email: String(form.get("email") ?? "").slice(0, 254),
  });
  if (!data) return { error: "No order matches that number and email. Check both and try again." };
  redirect(`/order/${data}`);
}

export async function submitReview(token: string, itemId: number, _: FormState, form: FormData): Promise<FormState> {
  const review = z.object({
    rating: z.coerce.number().int().min(1).max(5), title: z.string().trim().max(120),
    body: z.string().trim().max(3000), name: z.string().trim().min(1).max(60),
  }).safeParse(Object.fromEntries(form));
  if (!review.success) return { error: "Choose a star rating and enter the name to show." };
  const { error } = await publicDb().rpc("submit_review", {
    p_token: token, p_item_id: itemId, p_rating: review.data.rating,
    p_title: review.data.title, p_body: review.data.body, p_name: review.data.name,
  });
  if (error) return { error: shopperMessage(error) };
  revalidatePath(`/order/${token}`);
  return { done: true };
}

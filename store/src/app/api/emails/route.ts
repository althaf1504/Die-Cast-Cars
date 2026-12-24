import { sendOrderEmails } from "@/lib/email";

/** Sends the order emails that are waiting. The owner site calls it after marking an order shipped, and a daily job
    calls it for any that failed. Anyone may: it takes no input, and each email goes out once whoever asks. */
export async function POST() {
  await sendOrderEmails();
  return new Response(null, { status: 204 });
}
export const GET = POST;

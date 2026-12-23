/** What the store needs from a payment company. To switch, write another one of these and return it from ./index.ts. */
export interface PaymentProvider {
  name: string;
  /** Registers the amount with the provider and returns the provider's order id. */
  createOrder(input: { amount: number; receipt: string }): Promise<string>;
  /** Checks what the browser sent back. Returns null when it is not a genuine, completed payment. */
  verifyReturn(input: { orderId: string; paymentId: string; signature: string }): Promise<ConfirmedPayment | null>;
  /** Checks a server-to-server message. Throws when the signature is wrong, returns null when there is nothing to do. */
  readWebhook(body: string, headers: Headers): ConfirmedPayment | null;
}
export type ConfirmedPayment = { orderId: string; paymentId: string; amount: number };

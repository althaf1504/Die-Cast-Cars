# Die-Cast Cars

An online store for die-cast model cars, with its own admin area at `/admin`.
Next.js on Vercel, Supabase for the database, logins and photos, Razorpay for payments.

## What it does

- **Store:** catalogue, search, percentage discounts, cart, coupons, checkout, order tracking, customer accounts (details, addresses, past orders), and reviews from people whose order was delivered.
- **Admin:** orders and delivery steps, the buying list (what paid orders need from suppliers), products with photos and videos, quick stock and discount edits, WhatsApp messages, coupons, delivery options, reviews, policy pages, settings.

## Run it on your computer

You need Node 22 or later and Docker.

```sh
npm install
npm run db:start        # local database, with made-up sample products
cp .env.example .env.local
npx supabase status     # copy the URL and the two keys into .env.local
npm run dev
```

`npm test` checks the rules that protect money, stock and private data. It needs the local database running.

## Who can manage the store

Create their login in Supabase under Authentication > Users, copy its user id, then run:

```sql
insert into private.admins (user_id) values ('<user id>');
```

Being an admin depends on the id, never on an email address, because shoppers can also create logins. To remove someone, delete their row.

## Customer accounts

Shoppers sign up with an email and password, or check out as a guest and save the order to an account later.

- **Emails:** Supabase's built-in mail service only writes to your own team. Until you add your own mail service (Authentication > Emails > SMTP), turn off "Confirm email" so people can sign up. Password reset emails need the mail service too.
- **Links:** set the site's address under Authentication > URL Configuration, and allow `https://<your-site>/auth/callback**` as a redirect.

## WhatsApp

An order's admin page opens WhatsApp with a message written for its current step, and you press send. The wording is in `src/lib/whatsapp.ts`, ready to be reused if messages are later sent automatically through the WhatsApp Business Platform. `orders.whatsapp_ok` records who agreed to receive them.

## How the money is kept safe

- Prices, discounts, coupons and stock are worked out in the database (`private.quote`, `private.place_order`). Figures from the browser are never trusted.
- An unpaid order holds its stock for 30 minutes, then lets it go.
- A payment counts only after its signature and amount are checked. The webhook at `/api/webhooks/razorpay` confirms it even if the customer closes the page.
- To use another payment company, write one file like `src/lib/payments/razorpay.ts`, return it from `src/lib/payments/index.ts`, and change `src/lib/payments/browser.ts`.

## Turning on Razorpay

Checkout stays closed until `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `SUPABASE_SECRET_KEY` are set in Vercel. Add a webhook in Razorpay for `payment.captured` and `order.paid`, pointing at `https://<your-site>/api/webhooks/razorpay`, and put its secret in `RAZORPAY_WEBHOOK_SECRET`.

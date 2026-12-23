# Die-Cast Cars

An online store for die-cast model cars, with its own admin area at `/admin`.
Next.js on Vercel, Supabase for the database, logins and photos, Razorpay for payments.

## What it does

- **Store:** catalogue, search, offers, cart, coupons, checkout, order tracking, and reviews from people whose order was delivered.
- **Admin:** orders and delivery steps, the buying list (what paid orders need from suppliers), products and photos, coupons, delivery options, reviews, policy pages, settings.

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

Add the person's email to `private.admin_emails`, then create their login in Supabase under Authentication > Users:

```sql
insert into private.admin_emails (email) values ('someone@example.com');
```

To remove someone, delete them from both `private.admin_emails` and `private.admins`.

## How the money is kept safe

- Prices, offers, coupons and stock are worked out in the database (`private.quote`, `private.place_order`). Figures from the browser are never trusted.
- An unpaid order holds its stock for 30 minutes, then lets it go.
- A payment counts only after its signature and amount are checked. The webhook at `/api/webhooks/razorpay` confirms it even if the customer closes the page.
- To use another payment company, write one file like `src/lib/payments/razorpay.ts`, return it from `src/lib/payments/index.ts`, and change `src/lib/payments/browser.ts`.

## Turning on Razorpay

Checkout stays closed until `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `SUPABASE_SECRET_KEY` are set in Vercel. Add a webhook in Razorpay for `payment.captured` and `order.paid`, pointing at `https://<your-site>/api/webhooks/razorpay`, and put its secret in `RAZORPAY_WEBHOOK_SECRET`.

# Die-Cast Cars

Two websites that share one database: the store customers use, and a separate site where the owner runs it.
Next.js on Vercel, Supabase for the database, logins and photos, Razorpay for payments.

## What it does

- **Store:** catalogue, search, percentage discounts, cart, coupons, checkout, order tracking, customer accounts (details, addresses, past orders), and reviews from people whose order was delivered.
- **Owner's site:** a restock page (sold out and running low), orders and delivery steps, the buying list (what paid orders need from suppliers), products with photos and videos, quick stock and discount edits, WhatsApp messages, coupons, delivery options, reviews, policy pages, settings.

## Where things are

- `store/`: the customer website. It has no owner pages in it.
- `owner/`: the owner's website. It has its own address, login and plain design, and holds no secret keys.
- `shared/`: the few pieces both use, such as price formatting and the database's types.
- `supabase/`: the database both read and write, with the rules that decide who may do what.

## Run it on your computer

You need Node 22 or later and Docker.

```sh
npm install
npm run db:start        # local database, with made-up sample products
cp store/.env.example store/.env.local
cp owner/.env.example owner/.env.local
npx supabase status     # copy the URL and keys into both .env.local files
npm run dev:store       # http://localhost:3000
npm run dev:owner       # http://127.0.0.1:3001
```

Open the owner's site as `127.0.0.1`, not `localhost`. Browsers share logins between ports of the same name, and this keeps the two apart.

`npm test` checks the rules that protect money, stock and private data. It needs the local database running.

## Put it online

Make two Vercel projects from this repository, with **Root Directory** set to `store` for one and `owner` for the other. Give each the settings in its own `.env.example`. The owner's site needs `NEXT_PUBLIC_STORE_URL`, the store's address, for its links and WhatsApp messages.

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

An order's page on the owner's site opens WhatsApp with a message written for its current step, and you press send. The wording is in `owner/src/lib/whatsapp.ts`, ready to be reused if messages are later sent automatically through the WhatsApp Business Platform. `orders.whatsapp_ok` records who agreed to receive them.

## Sizes, series, drops, waiting lists and delivery dates

- **Actual size.** A product page draws the model beside a ₹10 coin and a hand, all to one scale. It uses the length typed on the product, or 4.5 m divided by the scale when that is blank.
- **Series and the garage.** Products with the same series name form a set. A customer's My Garage page shows the cars that were delivered to them and the ones on sale that are missing from each set they started.
- **Drops.** With "Goes on sale at" set, a product shows a countdown and its real stock. The database refuses to sell it earlier, and refuses to combine a drop with selling at zero stock.
- **Waiting lists.** Shoppers leave a WhatsApp number on a sold-out car or a drop. Once it can be bought, the owner's Waiting list page opens a ready-written chat for each person. Numbers are deleted 30 days after that.
- **Full set discount.** An order with every car of a series that is on sale, or the ones a signed-in shopper still needs, saves `set_discount` percent (5 to start, under Coupons). It never adds to a coupon: `private.quote` keeps whichever makes the order cheaper.
- **Gift wrapping.** Off until the owner turns it on under Delivery. The fee, the note and "no price in the parcel" show on the order.
- **Offer on the tow truck.** The owner picks a coupon on the Tow truck page. `truck_offer()` returns it only while it works, so the banner cannot show a dead code.
- **Order emails.** A trigger queues one `confirmed` and one `shipped` row in `order_emails`; `store/src/lib/email.ts` sends them through Resend. They run after a payment, when the owner marks an order shipped, and once a day for any that failed. Set `RESEND_API_KEY` and `EMAIL_FROM` on the store's Vercel project to switch them on. News older than two days is never sent.
- **Garage picture.** Drawn in the shopper's browser (`store/src/lib/garage-picture.ts`) and never uploaded.
- **Delivery dates.** `delivery_zones` holds days counted from Andhra Pradesh for groups of PIN codes, matched by their first digits. The owner edits them under Delivery. They start as estimates, not courier figures.

## The tow truck

Opening a model from a card sends a vintage tow truck (`store/src/lib/haul.ts`). It backs in, hooks the model and tows it off the right edge in 0.8 seconds; then the page opens, and the truck comes in from the left and drops the model on its stand. The page is fetched meanwhile, so the truck is the only wait, and a second click skips it. Another click takes over from the ride before it. People who ask their device for less motion see no ride.

The owner picks the truck on the owner site's Tow truck page: the Old workhorse, ten festival trucks and three other looks. A truck can have a last day, after which the Old workhorse comes back by itself. To add one, put its pictures in `store/public/tow/` and its measurements in `shared/trucks.ts`. The trucks are AI-made pictures. The Independence and Republic Day truck shows the colours but not the National Flag, because the Flag Code does not allow the flag as a decoration or on the sides of a vehicle.

Photos without a background (transparent PNG) are towed as the model alone. The owner site trims the empty space around them and marks them with `-cut` in the file name. Photos on white lose the white. Any other photo is towed as a whole picture.

## How the money is kept safe

- Prices, discounts, coupons and stock are worked out in the database (`private.quote`, `private.place_order`). Figures from the browser are never trusted.
- An unpaid order holds its stock for 30 minutes, then lets it go.
- A payment counts only after its signature and amount are checked. The webhook at `/api/webhooks/razorpay` confirms it even if the customer closes the page.
- To use another payment company, write one file like `store/src/lib/payments/razorpay.ts`, return it from `store/src/lib/payments/index.ts`, and change `store/src/lib/payments/browser.ts`.

## Turning on Razorpay

Checkout stays closed until `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `SUPABASE_SECRET_KEY` are set on the store's Vercel project. Add a webhook in Razorpay for `payment.captured` and `order.paid`, pointing at `https://<your-site>/api/webhooks/razorpay`, and put its secret in `RAZORPAY_WEBHOOK_SECRET`.

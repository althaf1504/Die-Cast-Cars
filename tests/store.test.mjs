// Runs against the local Supabase stack: `npm run db:start && npm test`
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const env = JSON.parse(
  execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
);
assert.match(env.API_URL, /127\.0\.0\.1|localhost/, "these tests write data, so they only run locally");
const opts = { auth: { persistSession: false } };
const shopper = createClient(env.API_URL, env.PUBLISHABLE_KEY, opts);
const server = createClient(env.API_URL, env.SECRET_KEY, opts);
const admin = createClient(env.API_URL, env.PUBLISHABLE_KEY, opts);
const stranger = createClient(env.API_URL, env.PUBLISHABLE_KEY, opts);
const sql = (q) => execFileSync("psql", [env.DB_URL, "-Atqc", q], { encoding: "utf8" }).trim();

const run = randomUUID().slice(0, 8);
let n = 0;
const phone = () => `+9198${String(Date.now()).slice(-5)}${String(n++).padStart(3, "0")}`;

async function ok(promise) {
  const { data, error } = await promise;
  assert.equal(error, null, error?.message);
  return data;
}
async function fails(promise, pattern) {
  const { error } = await promise;
  assert.ok(error, "expected this to be refused");
  if (pattern) assert.match(error.message, pattern);
}

async function product(values = {}) {
  const id = randomUUID().slice(0, 8);
  return ok(admin.from("products")
    .insert({ slug: `t-${id}`, sku: `T-${id}`, name: `Test ${id}`, price: 50000, stock: 5, status: "active", ...values })
    .select().single());
}
async function order(items, extra = {}) {
  const basket = { items: items.map(([p, quantity]) => ({ product_id: p.id, quantity })), coupon_code: extra.coupon_code };
  const expected_total = extra.expected_total ?? (await ok(shopper.rpc("quote_order", { p: basket }))).total;
  return server.rpc("place_order", { p: {
    ...basket, idempotency_key: randomUUID(), expected_total, name: "Asha Rao", email: `asha-${run}@example.com`,
    phone: phone(), address_line1: "12 MG Road", city: "Bengaluru", state: "Karnataka", postal_code: "560001", ...extra } });
}
async function pay(placed) {
  const ref = `order_${randomUUID()}`;
  await ok(server.rpc("start_payment", { p_token: placed.token, p_provider: "test", p_provider_order_id: ref, p_amount: placed.total }));
  const confirm = () => server.rpc("confirm_payment", { p_provider: "test", p_provider_order_id: ref, p_payment_id: `pay_${ref}`, p_amount: placed.total });
  await ok(confirm());
  return confirm;
}
const row = (placed) => ok(admin.from("orders").select("*, order_items(*)").eq("number", placed.number).single());
const stockOf = async (p) => (await ok(admin.from("products").select("stock").eq("id", p.id).single())).stock;
const move = (o, status, extra = {}) => admin.rpc("admin_update_order", { p_id: o.id, p_status: status, ...extra });

before(async () => {
  for (const [client, name] of [[admin, "owner"], [stranger, "stranger"]]) {
    const email = `${name}-${run}@example.com`;
    if (name === "owner") sql(`insert into private.admin_emails values ('${email}')`);
    const password = randomUUID();
    await ok(server.auth.admin.createUser({ email, password, email_confirm: true }));
    await ok(client.auth.signInWithPassword({ email, password }));
  }
});

test("only listed emails become admins", async () => {
  assert.equal(await ok(admin.rpc("is_admin")), true);
  assert.equal(await ok(stranger.rpc("is_admin")), false);
  assert.equal(await ok(shopper.rpc("is_admin")), false);
});

test("shoppers and ordinary logins cannot read or change private data", async () => {
  const p = await product();
  await ok(admin.from("product_sourcing").insert({ product_id: p.id, supplier_name: "Secret supplier", cost: 100 }));
  const placed = await ok(order([[p, 1]]));
  const o = await row(placed);
  for (const client of [shopper, stranger]) {
    for (const table of ["orders", "order_items", "order_events", "payments", "coupons", "product_sourcing", "items_needed", "product_sales"]) {
      const { data } = await client.from(table).select("*");
      assert.deepEqual(data ?? [], [], `${table} leaked`);
    }
    await client.from("products").update({ price: 1 }).eq("id", p.id);
    await client.from("store_settings").update({ store_name: "Hacked" }).eq("id", true);
    await fails(client.rpc("admin_update_order", { p_id: o.id, p_status: "cancelled" }));
    await fails(client.rpc("admin_mark_refunded", { p_id: o.id }));
    await fails(client.rpc("place_order", { p: {} }), /permission denied/);
    await fails(client.rpc("confirm_payment", { p_provider: "test", p_provider_order_id: "x", p_payment_id: "x", p_amount: 1 }), /permission denied/);
    await fails(client.from("products").insert({ slug: `h-${randomUUID()}`, sku: randomUUID(), name: "x", price: 1 }));
    await fails(client.storage.from("product-images").upload(`${randomUUID()}.png`, new Blob(["x"], { type: "image/png" })));
  }
  assert.equal((await ok(admin.from("products").select("price").eq("id", p.id).single())).price, 50000);
  assert.notEqual((await ok(admin.from("store_settings").select().single())).store_name, "Hacked");
});

test("drafts stay hidden and cannot be bought", async () => {
  const p = await product({ status: "draft" });
  assert.deepEqual(await ok(shopper.from("products").select("id").eq("id", p.id)), []);
  await fails(shopper.rpc("quote_order", { p: { items: [{ product_id: p.id, quantity: 1 }] } }), /no longer on sale/);
});

test("offers apply only inside their dates", async () => {
  const day = 864e5, at = (d) => new Date(Date.now() + d * day).toISOString();
  const live = await product({ sale_price: 40000, sale_starts_at: at(-1), sale_ends_at: at(1) });
  const over = await product({ sale_price: 40000, sale_ends_at: at(-1) });
  const soon = await product({ sale_price: 40000, sale_starts_at: at(1) });
  const prices = await ok(shopper.from("products").select("id, current_price").in("id", [live.id, over.id, soon.id]).order("id"));
  assert.deepEqual(prices.map((x) => x.current_price), [40000, 50000, 50000]);
});

test("bad quantities and altered totals are refused", async () => {
  const p = await product();
  for (const quantity of [0, -1, 21]) {
    await fails(shopper.rpc("quote_order", { p: { items: [{ product_id: p.id, quantity }] } }), /between 1 and 20/);
  }
  await fails(shopper.rpc("quote_order", { p: { items: [{ product_id: p.id, quantity: 9 }] } }), /not enough stock/);
  await fails(order([[p, 1]], { expected_total: 100 }), /Prices changed/);
  assert.equal(await stockOf(p), 5);
});

test("coupons: percent cap, minimum, use limits, and return on cancel", async () => {
  const p = await product({ stock: 50 });
  const code = `T${run.toUpperCase()}`;
  await ok(admin.from("coupons").insert({ code, kind: "percent", value: 50, max_discount: 10000, min_subtotal: 100000, usage_limit: 1 }));
  await fails(shopper.rpc("quote_order", { p: { items: [{ product_id: p.id, quantity: 1 }], coupon_code: code } }), /below the minimum/);
  const q = await ok(shopper.rpc("quote_order", { p: { items: [{ product_id: p.id, quantity: 2 }], coupon_code: code.toLowerCase() } }));
  assert.equal(q.discount, 10000);
  const placed = await ok(order([[p, 2]], { coupon_code: code }));
  await fails(shopper.rpc("quote_order", { p: { items: [{ product_id: p.id, quantity: 2 }], coupon_code: code } }), /fully used/);
  await ok(move(await row(placed), "cancelled"));
  await ok(shopper.rpc("quote_order", { p: { items: [{ product_id: p.id, quantity: 2 }], coupon_code: code } }));
  assert.equal(await stockOf(p), 50);
});

test("ten people racing for three cars: exactly three get one", async () => {
  const p = await product({ stock: 3 });
  const { total } = await ok(shopper.rpc("quote_order", { p: { items: [{ product_id: p.id, quantity: 1 }] } }));
  const results = await Promise.all(Array.from({ length: 10 }, () => order([[p, 1]], { expected_total: total })));
  assert.equal(results.filter((r) => !r.error).length, 3);
  assert.equal(await stockOf(p), 0);
});

test("a repeated checkout makes one order", async () => {
  const p = await product();
  const idempotency_key = randomUUID();
  const a = await ok(order([[p, 1]], { idempotency_key }));
  const b = await ok(order([[p, 1]], { idempotency_key }));
  assert.equal(a.number, b.number);
  assert.equal(await stockOf(p), 4);
});

test("payment confirms once, and a wrong amount is refused", async () => {
  const p = await product();
  const placed = await ok(order([[p, 1]]));
  await fails(server.rpc("start_payment", { p_token: placed.token, p_provider: "test", p_provider_order_id: randomUUID(), p_amount: 1 }), /does not match/);
  const confirmAgain = await pay(placed);
  await ok(confirmAgain());
  const view = await ok(shopper.rpc("get_order", { p_token: placed.token }));
  assert.equal(view.status, "confirmed");
  assert.equal(view.payment_status, "paid");
  assert.equal(view.events.length, 2);
});

test("unpaid orders release stock; money that arrives later is marked for refund", async () => {
  const p = await product();
  const placed = await ok(order([[p, 2]]));
  const ref = randomUUID();
  await ok(server.rpc("start_payment", { p_token: placed.token, p_provider: "test", p_provider_order_id: ref, p_amount: placed.total }));
  sql(`update public.orders set created_at = now() - interval '31 minutes' where number = '${placed.number}'; select private.release_unpaid_orders()`);
  assert.equal(await stockOf(p), 5);
  await ok(server.rpc("confirm_payment", { p_provider: "test", p_provider_order_id: ref, p_payment_id: ref, p_amount: placed.total }));
  const o = await row(placed);
  assert.deepEqual([o.status, o.payment_status], ["cancelled", "refund_due"]);
  await ok(admin.rpc("admin_mark_refunded", { p_id: o.id }));
  assert.equal((await row(placed)).payment_status, "refunded");
});

test("the buying list counts only what stock does not cover", async () => {
  const p = await product({ stock: 1, sell_without_stock: true });
  const placed = await ok(order([[p, 3]]));
  assert.deepEqual(await ok(admin.from("items_needed").select().eq("product_id", p.id)), [], "unpaid orders are not on the list");
  await pay(placed);
  const need = await ok(admin.from("items_needed").select().eq("product_id", p.id).single());
  assert.deepEqual([need.units_to_ship, need.units_to_buy, need.orders], [3, 2, 1]);
  await ok(admin.rpc("admin_mark_sourced", { p_item_ids: need.item_ids }));
  assert.equal((await ok(admin.from("items_needed").select().eq("product_id", p.id).single())).units_to_buy, 0);
});

test("delivery steps go in order, and only delivered items can be reviewed, once", async () => {
  const p = await product();
  const placed = await ok(order([[p, 1]]));
  await pay(placed);
  const o = await row(placed);
  const item = o.order_items[0].id;
  const review = (token = placed.token) => shopper.rpc("submit_review", { p_token: token, p_item_id: item, p_rating: 5, p_title: "Lovely", p_body: "Great paint", p_name: "Asha" });
  await fails(review(), /once it has been delivered/);
  await fails(move(o, "delivered"), /cannot move/);
  await ok(move(o, "shipped", { p_courier: "Delhivery", p_tracking_number: "D1", p_tracking_url: "https://example.com/D1" }));
  await ok(admin.rpc("admin_add_event", { p_id: o.id, p_note: "Reached Bengaluru hub" }));
  await ok(move(o, "out_for_delivery"));
  await ok(move(o, "delivered"));
  await fails(review(randomUUID()), /once it has been delivered/);
  await ok(review());
  await fails(review(), /already reviewed/);
  const view = await ok(shopper.rpc("get_order", { p_token: placed.token }));
  assert.equal(view.tracking_number, "D1");
  assert.ok(view.events.some((e) => e.note === "Reached Bengaluru hub"));
  assert.equal("admin_note" in view, false);
  assert.deepEqual(await ok(shopper.from("product_ratings").select("average, count").eq("product_id", p.id).single()), { average: 5, count: 1 });
  await ok(admin.from("reviews").update({ status: "hidden" }).eq("order_item_id", item));
  assert.deepEqual(await ok(shopper.from("reviews").select("id").eq("product_id", p.id)), []);
});

test("orders are found only with the matching email", async () => {
  const placed = await ok(order([[await product(), 1]]));
  assert.equal(await ok(shopper.rpc("find_order", { p_number: placed.number.toLowerCase(), p_email: `ASHA-${run}@example.com` })), placed.token);
  assert.equal(await ok(shopper.rpc("find_order", { p_number: placed.number, p_email: "other@example.com" })), null);
});

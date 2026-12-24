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

const ids = {};
before(async () => {
  for (const [client, name] of [[admin, "owner"], [stranger, "stranger"]]) {
    const email = `${name}-${run}@example.com`;
    const password = randomUUID();
    const { user } = await ok(server.auth.admin.createUser({ email, password, email_confirm: true }));
    ids[name] = user.id;
    if (name === "owner") sql(`insert into private.admins (user_id) values ('${user.id}')`);
    await ok(client.auth.signInWithPassword({ email, password }));
  }
});

test("only listed logins are admins", async () => {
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
    for (const table of ["orders", "order_items", "order_events", "payments", "coupons", "product_sourcing", "items_needed", "product_sales", "stock_alerts", "waiting_counts"]) {
      const { data } = await client.from(table).select("*");
      assert.deepEqual(data ?? [], [], `${table} leaked`);
    }
    await client.from("products").update({ price: 1 }).eq("id", p.id);
    await client.from("store_settings").update({ store_name: "Hacked" }).eq("id", true);
    await client.from("delivery_zones").update({ min_days: 0 }).gt("id", 0);
    await fails(client.rpc("admin_update_order", { p_id: o.id, p_status: "cancelled" }));
    await fails(client.rpc("admin_mark_refunded", { p_id: o.id }));
    await fails(client.rpc("place_order", { p: {} }), /permission denied/);
    await fails(client.rpc("confirm_payment", { p_provider: "test", p_provider_order_id: "x", p_payment_id: "x", p_amount: 1 }), /permission denied/);
    await fails(client.from("products").insert({ slug: `h-${randomUUID()}`, sku: randomUUID(), name: "x", price: 1 }));
    await fails(client.storage.from("product-images").upload(`${randomUUID()}.png`, new Blob(["x"], { type: "image/png" })));
  }
  assert.equal((await ok(admin.from("products").select("price").eq("id", p.id).single())).price, 50000);
  assert.notEqual((await ok(admin.from("store_settings").select().single())).store_name, "Hacked");
  assert.deepEqual(await ok(admin.from("delivery_zones").select("id").eq("min_days", 0)), []);
});

test("drafts stay hidden and cannot be bought", async () => {
  const p = await product({ status: "draft" });
  assert.deepEqual(await ok(shopper.from("products").select("id").eq("id", p.id)), []);
  await fails(shopper.rpc("quote_order", { p: { items: [{ product_id: p.id, quantity: 1 }] } }), /no longer on sale/);
});

test("discounts from 0 to 100% apply only inside their dates, in whole rupees", async () => {
  const day = 864e5, at = (d) => new Date(Date.now() + d * day).toISOString();
  const cases = [
    [{ discount_percent: 20 }, 40000],
    [{ discount_percent: 0 }, 50000],
    [{ discount_percent: 100 }, 0],
    [{ price: 49999, discount_percent: 15 }, 42500],
    [{ price: 160, discount_percent: 1 }, 160],
    [{ price: 49950 }, 49950],
    [{ discount_percent: 20, sale_starts_at: at(-1), sale_ends_at: at(1) }, 40000],
    [{ discount_percent: 20, sale_ends_at: at(-1) }, 50000],
    [{ discount_percent: 20, sale_starts_at: at(1) }, 50000],
  ];
  for (const [values, expected] of cases) {
    const p = await product(values);
    const { current_price } = await ok(shopper.from("products").select("current_price").eq("id", p.id).single());
    assert.equal(current_price, expected, JSON.stringify(values));
  }
  for (const discount_percent of [-1, 101]) {
    await fails(admin.from("products").insert({ slug: `x-${randomUUID()}`, sku: randomUUID(), name: "x", price: 100, discount_percent }), /discount_percent/);
  }
});

test("an order with nothing to pay is confirmed at once and owes no refund", async () => {
  const free = await ok(admin.from("coupons").insert({ code: `F${run.toUpperCase()}`, kind: "free_delivery" }).select().single());
  const p = await product({ discount_percent: 100 });
  const placed = await ok(order([[p, 1]], { coupon_code: free.code }));
  assert.equal(placed.total, 0);
  const o = await row(placed);
  assert.deepEqual([o.status, o.payment_status], ["confirmed", "paid"]);
  await ok(move(o, "cancelled"));
  assert.equal((await row(placed)).payment_status, "void");
  assert.equal(await stockOf(p), 5);
});

test("a video never becomes an item's picture", async () => {
  const p = await product();
  await ok(admin.from("product_images").insert([
    { product_id: p.id, url: "/a.mp4", kind: "video", position: 0 }, { product_id: p.id, url: "/a.webp", kind: "image", position: 1 }]));
  const q = await ok(shopper.rpc("quote_order", { p: { items: [{ product_id: p.id, quantity: 1 }] } }));
  assert.equal(q.items[0].image_url, "/a.webp");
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

test("customers see only their own details, addresses and orders", async () => {
  const email = `customer-${run}@example.com`, password = randomUUID();
  const customer = createClient(env.API_URL, env.PUBLISHABLE_KEY, opts);
  const { user } = await ok(server.auth.admin.createUser({ email, password, email_confirm: true }));
  await ok(customer.auth.signInWithPassword({ email, password }));

  await ok(customer.from("profiles").insert({ user_id: user.id, name: "Ravi", phone: "+919812345678" }));
  const home = { name: "Ravi", phone: "+919812345678", address_line1: "4 Park Street", city: "Kolkata", state: "West Bengal", postal_code: "700016" };
  const a = await ok(customer.from("addresses").insert({ ...home, is_default: true }).select().single());
  const b = await ok(customer.from("addresses").insert(home).select().single());
  await ok(customer.rpc("set_default_address", { p_id: b.id }));
  assert.deepEqual((await ok(customer.from("addresses").select("id").eq("is_default", true))).map((x) => x.id), [b.id]);

  // someone else can neither read them, change them, nor add to them
  for (const client of [stranger, shopper]) {
    for (const table of ["profiles", "addresses"]) assert.deepEqual((await client.from(table).select()).data ?? [], [], table);
    await client.from("addresses").update({ city: "Hacked" }).eq("id", a.id);
    await client.from("addresses").delete().eq("id", a.id);
    await fails(client.from("addresses").insert({ ...home, user_id: user.id }));
    await fails(client.from("profiles").insert({ user_id: user.id }));
  }
  await fails(customer.from("addresses").update({ user_id: ids.stranger }).eq("id", a.id));
  assert.equal((await ok(customer.from("addresses").select().eq("id", a.id).single())).city, "Kolkata");
  for (let i = 0; i < 8; i++) await ok(customer.from("addresses").insert(home));
  await fails(customer.from("addresses").insert(home), /up to 10/);

  // an order placed while signed in, and a guest order saved later with its private link
  const mine = await ok(order([[await product(), 1]], { user_id: user.id }));
  const guest = await ok(order([[await product(), 1]]));
  assert.deepEqual((await ok(customer.rpc("my_orders"))).map((o) => o.number), [mine.number]);
  await fails(shopper.rpc("claim_order", { p_token: guest.token }));
  await fails(customer.rpc("claim_order", { p_token: randomUUID() }), /another account/);
  await ok(customer.rpc("claim_order", { p_token: guest.token }));
  await fails(stranger.rpc("claim_order", { p_token: guest.token }), /another account/);
  const list = await ok(customer.rpc("my_orders"));
  assert.deepEqual(list.map((o) => o.number).sort(), [mine.number, guest.number].sort());
  assert.equal("admin_note" in list[0], false);
  assert.deepEqual(await ok(stranger.rpc("my_orders")), []);
  assert.deepEqual((await customer.from("orders").select()).data ?? [], []);
  await fails(shopper.rpc("my_orders"));
});

const quote = (items, extra = {}) => shopper.rpc("quote_order", { p: { items: items.map(([p, quantity]) => ({ product_id: p.id, quantity })), ...extra } });
const days = (q) => [q.min_days, q.max_days];

test("delivery is free from exactly ₹999, after coupons", async () => {
  const [a, b] = [await product({ price: 99900 }), await product({ price: 99800 })];
  const fee = (await ok(quote([[b, 1]]))).delivery_fee;
  assert.ok(fee > 0);
  const q = await ok(quote([[a, 1]]));
  assert.deepEqual([q.delivery_fee, q.free_above], [0, 99900]);
  const code = `Z${run.toUpperCase()}`;
  await ok(admin.from("coupons").insert({ code, kind: "fixed", value: 100 }));
  assert.equal((await ok(quote([[a, 1]], { coupon_code: code }))).delivery_fee, fee);
});

test("delivery days follow the PIN code, and the supplier's time is added only when a car must be bought", async () => {
  const p = await product({ stock: 1, sell_without_stock: true });
  const cases = { 520001: [2, 4], 500001: [3, 5], 560001: [3, 5], 380015: [4, 6], 395007: [5, 8], 781001: [7, 12], 682555: [7, 12], 682001: [3, 5] };
  for (const [pin, expected] of Object.entries(cases)) {
    assert.deepEqual(days(await ok(quote([[p, 1]], { postal_code: pin }))), expected, pin);
    assert.deepEqual(days(await ok(shopper.rpc("delivery_estimate", { p_pin: pin, p_product_id: p.id }))), expected, pin);
  }
  assert.deepEqual(days(await ok(quote([[p, 1]]))), [2, 12], "all of India until the PIN code is known");
  assert.equal(await ok(shopper.rpc("delivery_estimate", { p_pin: "12", p_product_id: p.id })), null);
  await ok(admin.from("store_settings").update({ supplier_days: 5 }).eq("id", true));
  try {
    assert.deepEqual(days(await ok(quote([[p, 1]], { postal_code: "520001" }))), [2, 4]);
    assert.deepEqual(days(await ok(quote([[p, 2]], { postal_code: "520001" }))), [7, 9]);
    const placed = await ok(order([[p, 2]], { postal_code: "781001" }));
    const o = await row(placed);
    assert.deepEqual([o.delivery_min_days, o.delivery_max_days], [12, 17]);
    assert.deepEqual(days(await ok(shopper.rpc("delivery_estimate", { p_pin: "520001", p_product_id: p.id }))), [7, 9]);
  } finally {
    await ok(admin.from("store_settings").update({ supplier_days: 0 }).eq("id", true));
  }
});

test("a drop shows early, cannot be bought early, and never sells more than its stock", async () => {
  const soon = await product({ launch_at: new Date(Date.now() + 36e5).toISOString() });
  assert.equal((await ok(shopper.from("products").select("id").eq("id", soon.id))).length, 1);
  await fails(quote([[soon, 1]]), /goes on sale on/);
  await fails(order([[soon, 1]], { expected_total: 57900 }), /goes on sale on/);
  await fails(admin.from("products").update({ sell_without_stock: true }).eq("id", soon.id), /launch_has_stock/);
  await ok(admin.from("products").update({ launch_at: new Date(Date.now() - 1000).toISOString() }).eq("id", soon.id));
  await ok(quote([[soon, 5]]));
  await fails(quote([[soon, 6]]), /not enough stock/);
});

test("waiting lists: only for cars that cannot be bought, once each, and private", async () => {
  const [out, inStock] = [await product({ stock: 0 }), await product()];
  const mine = "+919812345678", ask = (p, number = mine) => shopper.rpc("ask_for_alert", { p_product_id: p.id, p_phone: number });
  await fails(ask(inStock), /can be bought right now/);
  await fails(ask(await product({ stock: 0, status: "draft" })), /can be bought right now/);
  await fails(ask(out, "12345"));
  await ok(ask(out));
  await ok(ask(out));
  await ok(ask(out, phone()));
  await ok(ask(await product({ launch_at: new Date(Date.now() + 36e5).toISOString() })));
  const count = () => ok(admin.from("waiting_counts").select("people, ready").eq("product_id", out.id).single());
  assert.deepEqual(await count(), { people: 2, ready: false });
  await ok(admin.from("products").update({ stock: 4 }).eq("id", out.id));
  assert.deepEqual(await count(), { people: 2, ready: true });
  for (const client of [shopper, stranger]) {
    assert.deepEqual((await client.from("stock_alerts").select()).data ?? [], []);
    await client.from("stock_alerts").delete().eq("product_id", out.id);
  }
  const [first] = await ok(admin.from("stock_alerts").select("id").eq("product_id", out.id).order("id"));
  await ok(admin.from("stock_alerts").update({ told_at: new Date().toISOString() }).eq("id", first.id));
  assert.equal((await count()).people, 1);
  await ok(admin.from("stock_alerts").delete().eq("phone", mine));
});

test("a garage holds delivered cars and the ones missing from their series", async () => {
  const email = `garage-${run}@example.com`, password = randomUUID();
  const customer = createClient(env.API_URL, env.PUBLISHABLE_KEY, opts);
  const { user } = await ok(server.auth.admin.createUser({ email, password, email_confirm: true }));
  await ok(customer.auth.signInWithPassword({ email, password }));
  const series = `Set ${run}`;
  const [a, b, loose] = [await product({ series }), await product({ series: series.toUpperCase() }), await product()];
  await product({ series, status: "draft" });
  await product({ series: `Other ${run}` });
  const placed = await ok(order([[a, 2], [loose, 1]], { user_id: user.id }));
  await pay(placed);
  const cars = async () => (await ok(customer.rpc("my_garage"))).map((c) => [c.id, c.quantity]);
  assert.deepEqual(await cars(), [], "nothing parks before it is delivered");
  const o = await row(placed);
  await ok(move(o, "shipped"));
  await ok(move(o, "delivered"));
  assert.deepEqual((await cars()).sort(), [[a.id, 2], [b.id, 0], [loose.id, 1]].sort());
  assert.deepEqual(await ok(stranger.rpc("my_garage")), []);
  await fails(shopper.rpc("my_garage"));
  await ok(move(o, "returned"));
  assert.deepEqual(await cars(), []);
});

test("a complete set costs less, and never adds up with a coupon", async () => {
  const email = `set-${run}@example.com`, password = randomUUID();
  const customer = createClient(env.API_URL, env.PUBLISHABLE_KEY, opts);
  const { user } = await ok(server.auth.admin.createUser({ email, password, email_confirm: true }));
  await ok(customer.auth.signInWithPassword({ email, password }));
  const series = `Racers ${run}`;
  const [a, b, c] = [await product({ series, price: 30000 }), await product({ series: series.toLowerCase(), price: 30000 }), await product({ series, price: 30100 })];
  await product({ series, status: "draft" });
  await product({ series, launch_at: new Date(Date.now() + 864e5).toISOString() });

  const some = await ok(quote([[a, 1], [b, 1]]));
  assert.equal(some.set_discount, 0);
  assert.deepEqual([some.sets[0].complete, some.sets[0].missing.map((m) => m.product_id), some.sets[0].saving], [false, [c.id], 4500]);

  const all = await ok(quote([[a, 2], [b, 1], [c, 1]]));
  assert.deepEqual([all.set_discount, all.sets[0].complete], [4500, true], "one set, 5% in whole rupees");
  assert.equal(all.total, all.subtotal - 4500 + all.delivery_fee);
  assert.equal((await ok(quote([[a, 2], [b, 2], [c, 2]]))).set_discount, 9000);

  const small = `S${run.toUpperCase()}`, big = `B${run.toUpperCase()}`;
  await ok(admin.from("coupons").insert([{ code: small, kind: "fixed", value: 1000 }, { code: big, kind: "percent", value: 10 }]));
  const withSmall = await ok(quote([[a, 1], [b, 1], [c, 1]], { coupon_code: small }));
  assert.deepEqual([withSmall.set_discount, withSmall.discount, withSmall.coupon_code, withSmall.coupon_unused], [4500, 0, null, small]);
  const withBig = await ok(quote([[a, 1], [b, 1], [c, 1]], { coupon_code: big }));
  assert.deepEqual([withBig.set_discount, withBig.discount, withBig.coupon_code, withBig.coupon_unused], [0, 9010, big, null]);

  const placed = await ok(order([[a, 1], [b, 1], [c, 1]], { coupon_code: small }));
  const o = await row(placed);
  assert.deepEqual([o.set_discount, o.coupon_id, o.total], [4500, null, placed.total]);
  assert.equal((await ok(admin.from("coupons").select("used_count").eq("code", small).single())).used_count, 0);

  // Someone who already received two of the three saves on the last one. Nobody else can claim to be them.
  const first = await ok(order([[a, 1], [b, 1]], { user_id: user.id }));
  await pay(first);
  const f = await row(first);
  await ok(move(f, "shipped"));
  await ok(move(f, "delivered"));
  const last = { items: [{ product_id: c.id, quantity: 1 }], user_id: user.id };
  assert.equal((await ok(customer.rpc("quote_order", { p: last }))).set_discount, 1500);
  assert.equal((await ok(shopper.rpc("quote_order", { p: last }))).set_discount, 0);

  await ok(admin.from("products").update({ stock: 0 }).eq("id", c.id));
  assert.deepEqual((await ok(quote([[a, 1]]))).sets, [], "a set that cannot be finished is not offered");
});

test("gift wrapping is off until the owner turns it on, and its price is fixed by the store", async () => {
  const p = await product();
  await fails(quote([[p, 1]], { gift: true }), /not available/);
  await ok(admin.from("store_settings").update({ gift_on: true, gift_price: 6000 }).eq("id", true));
  try {
    const plain = await ok(quote([[p, 1]])), q = await ok(quote([[p, 1]], { gift: true }));
    assert.deepEqual([plain.gift_fee, q.gift_fee, q.total - plain.total], [0, 6000, 6000]);
    const extra = { gift: true, gift_note: " Happy birthday! ", gift_fee: 0 };
    await fails(order([[p, 1]], { ...extra, expected_total: plain.total }), /Prices changed/);
    const o = await row(await ok(order([[p, 1]], { ...extra, expected_total: q.total })));
    assert.deepEqual([o.gift, o.gift_fee, o.gift_note, o.total], [true, 6000, "Happy birthday!", q.total]);
    await fails(order([[p, 1]], { gift: true, gift_note: "x".repeat(301), expected_total: q.total }));
    assert.equal((await row(await ok(order([[p, 1]], { gift_note: "not a gift" })))).gift_note, "");
  } finally {
    await ok(admin.from("store_settings").update({ gift_on: false, gift_price: 4900 }).eq("id", true));
  }
});

test("the truck carries an offer only while its coupon works", async () => {
  const code = `OFF${run.toUpperCase()}`;
  assert.equal(await ok(shopper.rpc("truck_offer")), null);
  const c = await ok(admin.from("coupons").insert({ code, kind: "percent", value: 10 }).select().single());
  await shopper.from("store_settings").update({ truck_coupon_id: c.id }).eq("id", true);
  assert.equal(await ok(shopper.rpc("truck_offer")), null);
  await ok(admin.from("store_settings").update({ truck_coupon_id: c.id }).eq("id", true));
  assert.equal((await ok(shopper.rpc("truck_offer"))).code, code);
  for (const off of [{ active: false }, { active: true, ends_at: new Date(Date.now() - 1000).toISOString() }, { ends_at: null, usage_limit: 1, used_count: 1 }]) {
    await ok(admin.from("coupons").update(off).eq("id", c.id));
    assert.equal(await ok(shopper.rpc("truck_offer")), null);
  }
  await ok(admin.from("coupons").delete().eq("id", c.id));
  assert.equal((await ok(admin.from("store_settings").select().single())).truck_coupon_id, null);
});

test("each order queues one confirmation and one shipped email, handed out once", async () => {
  const p = await product();
  const mine = async (o) => (await ok(server.rpc("claim_emails"))).filter((m) => m.order_id === o.id).map((m) => m.kind);
  const placed = await ok(order([[p, 1]]));
  const o = await row(placed);
  assert.deepEqual(await mine(o), [], "not before it is paid");
  const confirm = await pay(placed);
  await ok(confirm());
  const [one, two] = await Promise.all([mine(o), mine(o)]);
  assert.deepEqual([...one, ...two], ["confirmed"]);
  await ok(server.rpc("finish_email", { p_order_id: o.id, p_kind: "confirmed", p_error: "" }));
  await ok(move(o, "processing"));
  await ok(move(o, "shipped", { p_courier: "Delhivery", p_tracking_number: "D1" }));
  assert.deepEqual(await mine(o), ["shipped"]);
  await ok(server.rpc("finish_email", { p_order_id: o.id, p_kind: "shipped", p_error: "mail service is down" }));
  assert.deepEqual(await mine(o), [], "waits before trying again");
  sql(`update public.order_emails set tried_at = now() - interval '3 minutes' where order_id = ${o.id}`);
  assert.deepEqual(await mine(o), ["shipped"]);
  sql(`update public.order_emails set tried_at = null, created_at = now() - interval '3 days' where order_id = ${o.id}`);
  assert.deepEqual(await mine(o), [], "old news is not sent");
  for (const client of [shopper, stranger]) {
    await fails(client.rpc("claim_emails"), /permission denied/);
    await fails(client.rpc("finish_email", { p_order_id: o.id, p_kind: "shipped", p_error: "" }), /permission denied/);
    assert.deepEqual((await client.from("order_emails").select("*")).data ?? [], []);
  }
});

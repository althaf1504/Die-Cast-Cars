-- Die-cast store: catalogue, orders, coupons, delivery, policies and reviews.
-- Money is stored in the currency's smallest unit (paise for INR).
-- Customers never write to tables directly. They go through the functions in
-- the "private" schema, which check prices, stock and coupons on the server.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;
alter default privileges in schema private revoke execute on functions from public;

create extension if not exists pg_cron;

-- ---------------------------------------------------------------- admins

create table private.admin_emails (
  email text primary key check (email = lower(email))
);

create table private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = (select auth.uid()));
$$;

-- A login becomes an admin only when its email is on the list AND confirmed.
create function private.sync_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null
     and exists (select 1 from private.admin_emails where email = lower(new.email)) then
    insert into private.admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;

create trigger sync_admin
  after insert or update of email, email_confirmed_at on auth.users
  for each row execute function private.sync_admin();

create function public.is_admin() returns boolean
language sql stable security invoker set search_path = '' as $$ select private.is_admin(); $$;

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new;
end $$;

-- ---------------------------------------------------------------- catalogue

create table public.categories (
  id bigint generated always as identity primary key,
  name text not null check (length(name) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  position int not null default 0
);

create table public.products (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sku text not null unique check (length(sku) between 1 and 60),
  name text not null check (length(name) between 1 and 160),
  brand text not null default '',
  scale text not null default '',
  description text not null default '',
  category_id bigint references public.categories (id) on delete set null,
  price int not null check (price > 0),
  sale_price int check (sale_price > 0),
  sale_starts_at timestamptz,
  sale_ends_at timestamptz,
  stock int not null default 0 check (stock >= 0),
  -- true: keep selling at zero stock, because the supplier fulfils the order
  sell_without_stock boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  featured boolean not null default false,
  search text generated always as (lower(name || ' ' || brand || ' ' || scale || ' ' || sku)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sale_below_price check (sale_price < price),
  constraint sale_window check (sale_ends_at > sale_starts_at)
);
create index products_category_idx on public.products (category_id);
create index products_active_idx on public.products (created_at desc) where status = 'active';
create trigger touch before update on public.products
  for each row execute function private.touch_updated_at();

create table public.product_images (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products (id) on delete cascade,
  url text not null check (url ~ '^(https?://|/)'),
  alt text not null default '',
  position int not null default 0
);
create index product_images_product_idx on public.product_images (product_id, position);

-- Supplier details are kept apart so the storefront can never read them.
create table public.product_sourcing (
  product_id bigint primary key references public.products (id) on delete cascade,
  supplier_name text not null default '',
  supplier_url text not null default '' check (supplier_url = '' or supplier_url ~ '^https?://'),
  cost int check (cost >= 0),
  notes text not null default ''
);

-- Exposed to the API as products.current_price
create function public.current_price(p public.products) returns int
language sql stable set search_path = '' as $$
  select case
    when p.sale_price is not null
     and (p.sale_starts_at is null or p.sale_starts_at <= now())
     and (p.sale_ends_at is null or p.sale_ends_at > now())
    then p.sale_price else p.price end;
$$;

-- ---------------------------------------------------------------- store setup

create table public.store_settings (
  id boolean primary key default true check (id),
  store_name text not null default 'Die-Cast Cars',
  announcement text not null default '',
  support_email text not null default '',
  support_phone text not null default '',
  business_address text not null default '',
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.store_settings
  for each row execute function private.touch_updated_at();
insert into public.store_settings default values;

create table public.delivery_methods (
  id bigint generated always as identity primary key,
  name text not null check (length(name) between 1 and 80),
  description text not null default '',
  price int not null check (price >= 0),
  free_above int check (free_above > 0),
  min_days int not null check (min_days >= 0),
  max_days int not null,
  active boolean not null default true,
  position int not null default 0,
  check (max_days >= min_days)
);

create table public.policies (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (length(title) between 1 and 120),
  body text not null default '',
  published boolean not null default false,
  position int not null default 0,
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.policies
  for each row execute function private.touch_updated_at();

create table public.coupons (
  id bigint generated always as identity primary key,
  code text not null unique check (code ~ '^[A-Z0-9_-]{3,30}$'),
  kind text not null check (kind in ('percent', 'fixed', 'free_delivery')),
  value int not null default 0,
  min_subtotal int not null default 0 check (min_subtotal >= 0),
  max_discount int check (max_discount > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit int check (usage_limit > 0),
  per_customer_limit int check (per_customer_limit > 0),
  used_count int not null default 0 check (used_count >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((kind = 'percent' and value between 1 and 100)
      or (kind = 'fixed' and value > 0)
      or (kind = 'free_delivery' and value = 0)),
  check (ends_at > starts_at)
);

-- ---------------------------------------------------------------- orders

create table public.orders (
  id bigint generated always as identity primary key,
  number text not null unique,
  -- Whoever holds this link can see the order, so it is long and random.
  access_token uuid not null unique default gen_random_uuid(),
  idempotency_key uuid not null unique,
  status text not null check (status in ('pending_payment', 'confirmed', 'processing',
    'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid',
    'refund_due', 'refunded', 'void')),
  customer_name text not null check (length(customer_name) between 1 and 120),
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  phone text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  address_line1 text not null check (length(address_line1) between 3 and 200),
  address_line2 text not null default '' check (length(address_line2) <= 200),
  city text not null check (length(city) between 1 and 100),
  state text not null check (length(state) between 1 and 100),
  postal_code text not null check (length(postal_code) between 3 and 12),
  country text not null default 'IN' check (country ~ '^[A-Z]{2}$'),
  subtotal int not null check (subtotal > 0),
  discount int not null default 0 check (discount >= 0 and discount <= subtotal),
  delivery_fee int not null check (delivery_fee >= 0),
  total int generated always as (subtotal - discount + delivery_fee) stored,
  coupon_id bigint references public.coupons (id) on delete restrict,
  coupon_code text,
  delivery_name text not null,
  delivery_min_days int not null,
  delivery_max_days int not null,
  courier text not null default '',
  tracking_number text not null default '',
  tracking_url text not null default '' check (tracking_url = '' or tracking_url ~ '^https?://'),
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  updated_at timestamptz not null default now()
);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_created_idx on public.orders (created_at desc);
create index orders_phone_idx on public.orders (phone, created_at desc);
create index orders_coupon_idx on public.orders (coupon_id) where coupon_id is not null;
create trigger touch before update on public.orders
  for each row execute function private.touch_updated_at();

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders (id) on delete cascade,
  product_id bigint not null references public.products (id) on delete restrict,
  name text not null,
  sku text not null,
  image_url text,
  unit_price int not null check (unit_price > 0),
  quantity int not null check (quantity between 1 and 20),
  -- how many units were not in stock and must be bought from the supplier
  to_source int not null default 0,
  sourced_at timestamptz,
  unique (order_id, product_id),
  check (to_source between 0 and quantity)
);
create index order_items_product_idx on public.order_items (product_id);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders (id) on delete cascade,
  status text,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index order_events_order_idx on public.order_events (order_id, created_at);

create table public.payments (
  id bigint generated always as identity primary key,
  order_id bigint not null unique references public.orders (id) on delete cascade,
  provider text not null,
  provider_order_id text not null,
  provider_payment_id text,
  amount int not null check (amount > 0),
  status text not null default 'created' check (status in ('created', 'paid', 'refunded')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  unique (provider, provider_order_id),
  unique (provider, provider_payment_id)
);

create table public.reviews (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products (id) on delete cascade,
  -- one review per item bought
  order_item_id bigint not null unique references public.order_items (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  title text not null default '' check (length(title) <= 120),
  body text not null default '' check (length(body) <= 3000),
  display_name text not null check (length(display_name) between 1 and 60),
  status text not null default 'published' check (status in ('published', 'hidden')),
  reply text not null default '' check (length(reply) <= 3000),
  created_at timestamptz not null default now()
);
create index reviews_product_idx on public.reviews (product_id, created_at desc);

-- ---------------------------------------------------------------- checkout

-- Works out the price of a basket. The browser's own figures are never used.
create function private.quote(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_items jsonb; v_subtotal bigint; v_count int; v_wanted int; v_bad text;
  v_method public.delivery_methods; v_coupon public.coupons;
  v_discount int := 0; v_delivery int; v_code text;
  v_used int;
begin
  if jsonb_typeof(p -> 'items') is distinct from 'array'
     or jsonb_array_length(p -> 'items') not between 1 and 50 then
    raise exception 'Your cart is empty.' using errcode = 'P0001';
  end if;
  select count(*), count(distinct (i ->> 'product_id')) into v_count, v_wanted
    from jsonb_array_elements(p -> 'items') i;
  if v_count <> v_wanted then
    raise exception 'The same item is in the cart twice.' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(p -> 'items') i
             where (i ->> 'quantity')::int not between 1 and 20) then
    raise exception 'You can order between 1 and 20 of each item.' using errcode = 'P0001';
  end if;

  select jsonb_agg(jsonb_build_object(
           'product_id', pr.id, 'name', pr.name, 'sku', pr.sku, 'slug', pr.slug,
           'image_url', (select url from public.product_images im where im.product_id = pr.id
                         order by position, id limit 1),
           'unit_price', public.current_price(pr), 'quantity', (i ->> 'quantity')::int)
           order by pr.id),
         sum(public.current_price(pr)::bigint * (i ->> 'quantity')::int), count(*)
    into v_items, v_subtotal, v_count
    from jsonb_array_elements(p -> 'items') i
    join public.products pr on pr.id = (i ->> 'product_id')::bigint and pr.status = 'active';
  if v_count <> v_wanted then
    raise exception 'An item in your cart is no longer on sale. Remove it to continue.' using errcode = 'P0001';
  end if;
  if v_subtotal > 100000000 then
    raise exception 'This order is too large to place online. Contact us instead.' using errcode = 'P0001';
  end if;

  select pr.name into v_bad
    from jsonb_array_elements(p -> 'items') i
    join public.products pr on pr.id = (i ->> 'product_id')::bigint
   where not pr.sell_without_stock and pr.stock < (i ->> 'quantity')::int limit 1;
  if v_bad is not null then
    raise exception 'There is not enough stock of %.', v_bad using errcode = 'P0001';
  end if;

  if p ->> 'delivery_method_id' is null then
    select * into v_method from public.delivery_methods where active order by position, id limit 1;
  else
    select * into v_method from public.delivery_methods
     where active and id = (p ->> 'delivery_method_id')::bigint;
  end if;
  if v_method.id is null then
    raise exception 'That delivery option is not available.' using errcode = 'P0001';
  end if;

  v_code := nullif(upper(trim(p ->> 'coupon_code')), '');
  if v_code is not null then
    select * into v_coupon from public.coupons where code = v_code;
    if v_coupon.id is null or not v_coupon.active or v_coupon.starts_at > now() then
      raise exception 'That coupon code is not valid.' using errcode = 'P0001';
    elsif v_coupon.ends_at <= now() then
      raise exception 'That coupon has expired.' using errcode = 'P0001';
    elsif v_coupon.used_count >= v_coupon.usage_limit then
      raise exception 'That coupon has been fully used.' using errcode = 'P0001';
    elsif v_subtotal < v_coupon.min_subtotal then
      raise exception 'Your cart is below the minimum for that coupon.'
        using errcode = 'P0001', detail = v_coupon.min_subtotal::text;
    end if;
    if v_coupon.per_customer_limit is not null and p ->> 'email' is not null then
      select count(*) into v_used from public.orders
       where coupon_id = v_coupon.id and status <> 'cancelled'
         and (email = lower(trim(p ->> 'email')) or phone = p ->> 'phone');
      if v_used >= v_coupon.per_customer_limit then
        raise exception 'You have already used that coupon.' using errcode = 'P0001';
      end if;
    end if;
    v_discount := case v_coupon.kind
      when 'percent' then least(v_subtotal * v_coupon.value / 100, coalesce(v_coupon.max_discount, 2147483647))
      when 'fixed' then least(v_coupon.value, v_subtotal)
      else 0 end;
  end if;

  v_delivery := case
    when v_coupon.kind = 'free_delivery' then 0
    when v_method.free_above is not null and v_subtotal - v_discount >= v_method.free_above then 0
    else v_method.price end;

  return jsonb_build_object(
    'items', v_items, 'subtotal', v_subtotal, 'discount', v_discount,
    'delivery_fee', v_delivery,
    'total', v_subtotal - v_discount + v_delivery,
    'coupon_id', v_coupon.id, 'coupon_code', v_coupon.code,
    'delivery_method_id', v_method.id, 'delivery_name', v_method.name,
    'min_days', v_method.min_days, 'max_days', v_method.max_days);
end $$;

create function private.place_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  q jsonb; v_order public.orders; v_item jsonb;
  v_stock int; v_from_stock int;
  v_phone text := regexp_replace(coalesce(p ->> 'phone', ''), '[\s()-]', '', 'g');
  v_email text := lower(trim(p ->> 'email')); v_number text;
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; v_bytes bytea;
begin
  -- A double click or a retry returns the first order instead of making another.
  select * into v_order from public.orders where idempotency_key = (p ->> 'idempotency_key')::uuid;
  if v_order.id is not null then
    return jsonb_build_object('number', v_order.number, 'token', v_order.access_token,
      'total', v_order.total);
  end if;

  -- Serialise orders from one phone number so the limit below holds.
  perform pg_advisory_xact_lock(hashtextextended(v_phone, 0));
  if (select count(*) from public.orders where phone = v_phone
        and created_at > now() - interval '24 hours'
        and status = 'pending_payment') >= 5 then
    raise exception 'There are several unpaid orders for this phone number. Finish paying for one, or try again in 30 minutes.'
      using errcode = 'P0001';
  end if;

  -- Lock in a fixed order so two baskets cannot deadlock or oversell.
  perform 1 from public.products
    where id in (select (i ->> 'product_id')::bigint from jsonb_array_elements(p -> 'items') i)
    order by id for update;
  if nullif(trim(p ->> 'coupon_code'), '') is not null then
    perform 1 from public.coupons where code = upper(trim(p ->> 'coupon_code')) for update;
  end if;

  q := private.quote(p || jsonb_build_object('email', v_email, 'phone', v_phone));
  if (q ->> 'total')::int is distinct from (p ->> 'expected_total')::int then
    raise exception 'Prices changed while you were checking out. Review the new total and try again.'
      using errcode = 'P0001';
  end if;

  if (q ->> 'total')::int < 100 then
    raise exception 'An order has to come to at least 1 rupee to be paid online.' using errcode = 'P0001';
  end if;

  v_bytes := extensions.gen_random_bytes(9);
  select 'DC-' || string_agg(substr(v_alphabet, get_byte(v_bytes, n) % 32 + 1, 1), '' order by n)
    into v_number from generate_series(0, 8) n;

  insert into public.orders (number, idempotency_key, status,
    customer_name, email, phone, address_line1, address_line2, city, state, postal_code, country,
    subtotal, discount, delivery_fee, coupon_id, coupon_code,
    delivery_name, delivery_min_days, delivery_max_days)
  values (v_number, (p ->> 'idempotency_key')::uuid, 'pending_payment',
    trim(p ->> 'name'), v_email, v_phone, trim(p ->> 'address_line1'),
    trim(coalesce(p ->> 'address_line2', '')), trim(p ->> 'city'), trim(p ->> 'state'),
    trim(p ->> 'postal_code'), coalesce(p ->> 'country', 'IN'),
    (q ->> 'subtotal')::int, (q ->> 'discount')::int, (q ->> 'delivery_fee')::int,
    (q ->> 'coupon_id')::bigint, q ->> 'coupon_code',
    q ->> 'delivery_name', (q ->> 'min_days')::int, (q ->> 'max_days')::int)
  returning * into v_order;

  for v_item in select * from jsonb_array_elements(q -> 'items') loop
    select stock into v_stock from public.products where id = (v_item ->> 'product_id')::bigint;
    v_from_stock := least(v_stock, (v_item ->> 'quantity')::int);
    update public.products set stock = stock - v_from_stock
      where id = (v_item ->> 'product_id')::bigint and v_from_stock > 0;
    insert into public.order_items (order_id, product_id, name, sku, image_url, unit_price, quantity, to_source)
    values (v_order.id, (v_item ->> 'product_id')::bigint, v_item ->> 'name', v_item ->> 'sku',
      v_item ->> 'image_url', (v_item ->> 'unit_price')::int, (v_item ->> 'quantity')::int,
      (v_item ->> 'quantity')::int - v_from_stock);
  end loop;

  if v_order.coupon_id is not null then
    update public.coupons set used_count = used_count + 1 where id = v_order.coupon_id;
  end if;
  insert into public.order_events (order_id, status) values (v_order.id, v_order.status);

  return jsonb_build_object('number', v_order.number, 'token', v_order.access_token,
    'total', v_order.total);
end $$;

-- Puts stock and the coupon use back. The caller must hold the order's row lock.
create function private.cancel_locked(p_order public.orders, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.products pr set stock = pr.stock + (oi.quantity - oi.to_source)
    from public.order_items oi
   where oi.order_id = p_order.id and pr.id = oi.product_id;
  if p_order.coupon_id is not null then
    update public.coupons set used_count = greatest(used_count - 1, 0) where id = p_order.coupon_id;
  end if;
  update public.orders set status = 'cancelled',
    payment_status = case payment_status when 'paid' then 'refund_due' else 'void' end
   where id = p_order.id;
  insert into public.order_events (order_id, status, note) values (p_order.id, 'cancelled', p_note);
end $$;

-- Unpaid online orders give their stock back after 30 minutes.
create function private.release_unpaid_orders() returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  for o in select * from public.orders
            where status = 'pending_payment' and created_at < now() - interval '30 minutes'
            order by id for update skip locked loop
    perform private.cancel_locked(o, 'Payment was not completed in time.');
  end loop;
end $$;
select cron.schedule('release-unpaid-orders', '*/5 * * * *', 'select private.release_unpaid_orders()');

-- ---------------------------------------------------------------- payments (server key only)

create function private.start_payment(p_token uuid, p_provider text, p_provider_order_id text, p_amount int) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  select * into o from public.orders where access_token = p_token for update;
  if o.id is null or o.status <> 'pending_payment' then raise exception 'This order is not waiting for payment.'; end if;
  if o.total <> p_amount then raise exception 'Payment amount does not match the order.'; end if;
  insert into public.payments (order_id, provider, provider_order_id, amount)
  values (o.id, p_provider, p_provider_order_id, p_amount);
end $$;

-- Safe to call many times: the browser and the provider's webhook both report success.
create function private.confirm_payment(p_provider text, p_provider_order_id text, p_payment_id text, p_amount int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare pay public.payments; o public.orders; v_order_id bigint;
begin
  select order_id into v_order_id from public.payments
   where provider = p_provider and provider_order_id = p_provider_order_id;
  if v_order_id is null then raise exception 'Unknown payment.'; end if;
  select * into o from public.orders where id = v_order_id for update;
  select * into pay from public.payments
   where provider = p_provider and provider_order_id = p_provider_order_id for update;
  if pay.status <> 'created' then return o.access_token; end if;
  if pay.amount <> p_amount then raise exception 'Payment amount does not match the order.'; end if;

  update public.payments set status = 'paid', provider_payment_id = p_payment_id, paid_at = now() where id = pay.id;
  if o.status = 'pending_payment' then
    update public.orders set status = 'confirmed', payment_status = 'paid' where id = o.id;
    insert into public.order_events (order_id, status) values (o.id, 'confirmed');
  else
    -- Paid after the order was cancelled: the money must go back.
    update public.orders set payment_status = 'refund_due' where id = o.id;
    insert into public.order_events (order_id, note)
    values (o.id, 'Your payment arrived after this order was cancelled. It will be refunded.');
  end if;
  return o.access_token;
end $$;

-- ---------------------------------------------------------------- customer order pages

create function private.get_order(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'number', o.number, 'token', o.access_token, 'status', o.status,
    'payment_status', o.payment_status,
    'customer_name', o.customer_name, 'email', o.email, 'phone', o.phone,
    'address_line1', o.address_line1, 'address_line2', o.address_line2, 'city', o.city,
    'state', o.state, 'postal_code', o.postal_code,
    'subtotal', o.subtotal, 'discount', o.discount, 'delivery_fee', o.delivery_fee,
    'total', o.total, 'coupon_code', o.coupon_code,
    'delivery_name', o.delivery_name, 'min_days', o.delivery_min_days, 'max_days', o.delivery_max_days,
    'courier', o.courier, 'tracking_number', o.tracking_number, 'tracking_url', o.tracking_url,
    'created_at', o.created_at, 'delivered_at', o.delivered_at,
    'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'image_url', i.image_url,
        'slug', p.slug, 'unit_price', i.unit_price, 'quantity', i.quantity,
        'review', (select jsonb_build_object('rating', r.rating, 'title', r.title, 'body', r.body)
                     from public.reviews r where r.order_item_id = i.id)) order by i.id)
      from public.order_items i join public.products p on p.id = i.product_id where i.order_id = o.id),
    'events', (select jsonb_agg(jsonb_build_object('status', e.status, 'note', e.note, 'at', e.created_at)
        order by e.created_at, e.id) from public.order_events e where e.order_id = o.id))
  from public.orders o where o.access_token = p_token;
$$;

create function private.find_order(p_number text, p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select access_token from public.orders
   where number = upper(trim(p_number)) and email = lower(trim(p_email));
$$;

create function private.submit_review(p_token uuid, p_item_id bigint, p_rating int, p_title text, p_body text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_product bigint;
begin
  select i.product_id into v_product
    from public.order_items i join public.orders o on o.id = i.order_id
   where i.id = p_item_id and o.access_token = p_token and o.status = 'delivered';
  if v_product is null then
    raise exception 'You can review an item once it has been delivered.' using errcode = 'P0001';
  end if;
  insert into public.reviews (product_id, order_item_id, rating, title, body, display_name)
  values (v_product, p_item_id, p_rating, trim(p_title), trim(p_body), trim(p_name));
exception when unique_violation then
  raise exception 'You have already reviewed this item.' using errcode = 'P0001';
end $$;

-- ---------------------------------------------------------------- admin order handling

create function private.admin_update_order(p_id bigint, p_status text, p_note text,
  p_courier text, p_tracking_number text, p_tracking_url text, p_restock boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; v_allowed text[];
begin
  if not private.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select * into o from public.orders where id = p_id for update;
  if o.id is null then raise exception 'Order not found.' using errcode = 'P0001'; end if;

  v_allowed := case o.status
    when 'pending_payment' then array['cancelled']
    when 'confirmed' then array['processing', 'shipped', 'cancelled']
    when 'processing' then array['shipped', 'cancelled']
    when 'shipped' then array['out_for_delivery', 'delivered', 'returned']
    when 'out_for_delivery' then array['delivered', 'returned']
    when 'delivered' then array['returned']
    else array[]::text[] end;
  if p_status <> all (v_allowed) then
    raise exception 'This order cannot move from % to %.', replace(o.status, '_', ' '), replace(p_status, '_', ' ')
      using errcode = 'P0001';
  end if;

  if p_status = 'cancelled' then
    perform private.cancel_locked(o, coalesce(p_note, ''));
    return;
  end if;

  update public.orders set status = p_status,
    courier = coalesce(nullif(trim(p_courier), ''), courier),
    tracking_number = coalesce(nullif(trim(p_tracking_number), ''), tracking_number),
    tracking_url = coalesce(nullif(trim(p_tracking_url), ''), tracking_url),
    delivered_at = case when p_status = 'delivered' then now() else delivered_at end,
    payment_status = case
      when p_status = 'returned' and payment_status = 'paid' then 'refund_due'
      else payment_status end
   where id = p_id;
  if p_status = 'returned' and p_restock then
    update public.products pr set stock = pr.stock + oi.quantity
      from public.order_items oi where oi.order_id = p_id and pr.id = oi.product_id;
  end if;
  insert into public.order_events (order_id, status, note) values (p_id, p_status, coalesce(p_note, ''));
end $$;

create function private.admin_add_event(p_id bigint, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  if length(trim(p_note)) = 0 then raise exception 'Write an update first.' using errcode = 'P0001'; end if;
  insert into public.order_events (order_id, note) values (p_id, trim(p_note));
end $$;

create function private.admin_mark_refunded(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  update public.orders set payment_status = 'refunded' where id = p_id and payment_status = 'refund_due';
  if not found then raise exception 'This order has no refund due.' using errcode = 'P0001'; end if;
  update public.payments set status = 'refunded' where order_id = p_id and status = 'paid';
  insert into public.order_events (order_id, note) values (p_id, 'Refund sent.');
end $$;

create function private.admin_mark_sourced(p_item_ids bigint[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  update public.order_items set sourced_at = now()
   where id = any (p_item_ids) and to_source > 0 and sourced_at is null;
end $$;

-- ---------------------------------------------------------------- API entry points

create function public.quote_order(p jsonb) returns jsonb
language sql stable set search_path = '' as $$ select private.quote(p);
$$;
create function public.place_order(p jsonb) returns jsonb
language sql set search_path = '' as $$ select private.place_order(p);
$$;
create function public.get_order(p_token uuid) returns jsonb
language sql stable set search_path = '' as $$ select private.get_order(p_token);
$$;
create function public.find_order(p_number text, p_email text) returns uuid
language sql stable set search_path = '' as $$ select private.find_order(p_number, p_email);
$$;
create function public.submit_review(p_token uuid, p_item_id bigint, p_rating int, p_title text, p_body text, p_name text) returns void
language sql set search_path = '' as $$
  select private.submit_review(p_token, p_item_id, p_rating, p_title, p_body, p_name);
$$;
create function public.start_payment(p_token uuid, p_provider text, p_provider_order_id text, p_amount int) returns void
language sql set search_path = '' as $$
  select private.start_payment(p_token, p_provider, p_provider_order_id, p_amount);
$$;
create function public.confirm_payment(p_provider text, p_provider_order_id text, p_payment_id text, p_amount int) returns uuid
language sql set search_path = '' as $$
  select private.confirm_payment(p_provider, p_provider_order_id, p_payment_id, p_amount);
$$;
create function public.admin_update_order(p_id bigint, p_status text, p_note text default '', p_courier text default '',
  p_tracking_number text default '', p_tracking_url text default '', p_restock boolean default false) returns void
language sql set search_path = '' as $$
  select private.admin_update_order(p_id, p_status, p_note, p_courier, p_tracking_number, p_tracking_url, p_restock);
$$;
create function public.admin_add_event(p_id bigint, p_note text) returns void
language sql set search_path = '' as $$ select private.admin_add_event(p_id, p_note);
$$;
create function public.admin_mark_refunded(p_id bigint) returns void
language sql set search_path = '' as $$ select private.admin_mark_refunded(p_id);
$$;
create function public.admin_mark_sourced(p_item_ids bigint[]) returns void
language sql set search_path = '' as $$ select private.admin_mark_sourced(p_item_ids);
$$;

-- ---------------------------------------------------------------- views

create view public.product_ratings with (security_invoker = true) as
  select product_id, round(avg(rating), 1) as average, count(*)::int as count
    from public.reviews where status = 'published' group by product_id;

-- What has been ordered but not shipped, and how much of it must be bought.
create view public.items_needed with (security_invoker = true) as
  select oi.product_id, p.name, p.sku, p.stock,
         count(distinct o.id)::int as orders,
         sum(oi.quantity)::int as units_to_ship,
         coalesce(sum(oi.to_source) filter (where oi.sourced_at is null), 0)::int as units_to_buy,
         coalesce(array_agg(oi.id) filter (where oi.to_source > 0 and oi.sourced_at is null), '{}') as item_ids,
         s.supplier_name, s.supplier_url, s.cost
    from public.order_items oi
    join public.orders o on o.id = oi.order_id and o.status in ('confirmed', 'processing')
    join public.products p on p.id = oi.product_id
    left join public.product_sourcing s on s.product_id = p.id

  group by oi.product_id, p.name, p.sku, p.stock, s.supplier_name, s.supplier_url, s.cost;

create view public.product_sales with (security_invoker = true) as
  select oi.product_id, p.name, p.sku, sum(oi.quantity)::int as units,
         sum(oi.quantity::bigint * oi.unit_price) as revenue
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
     and o.status not in ('pending_payment', 'cancelled', 'returned')
    join public.products p on p.id = oi.product_id

  group by oi.product_id, p.name, p.sku;

create function public.sales_since(p_since timestamptz) returns table (orders int, revenue bigint)
language sql stable set search_path = '' as $$
  select count(*)::int, coalesce(sum(total), 0)::bigint from public.orders
   where created_at >= p_since and payment_status = 'paid';
$$;

-- ---------------------------------------------------------------- access rules

revoke all on all tables in schema public from anon, authenticated;
revoke all on all tables in schema private from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

grant select on public.categories, public.products, public.product_images, public.store_settings,
  public.delivery_methods, public.policies, public.product_ratings to anon, authenticated;
grant select (id, product_id, rating, title, body, display_name, status, reply, created_at)
  on public.reviews to anon;

grant insert, update, delete on public.categories, public.products, public.product_images,
  public.delivery_methods, public.policies to authenticated;
grant select, insert, update, delete on public.product_sourcing, public.coupons to authenticated;
grant update on public.store_settings to authenticated;
grant select on public.orders, public.order_items, public.order_events, public.payments,
  public.reviews, public.items_needed, public.product_sales to authenticated;
grant update (admin_note) on public.orders to authenticated;
grant update (status, reply) on public.reviews to authenticated;

grant select on public.orders, public.payments to service_role;

grant execute on function public.current_price(public.products), public.is_admin(), private.is_admin(),
  public.quote_order(jsonb), private.quote(jsonb),
  public.get_order(uuid), private.get_order(uuid), public.find_order(text, text), private.find_order(text, text),
  public.submit_review(uuid, bigint, int, text, text, text), private.submit_review(uuid, bigint, int, text, text, text)
  to anon, authenticated, service_role;
grant execute on function
  public.admin_update_order(bigint, text, text, text, text, text, boolean),
  private.admin_update_order(bigint, text, text, text, text, text, boolean),
  public.admin_add_event(bigint, text), private.admin_add_event(bigint, text),
  public.admin_mark_refunded(bigint), private.admin_mark_refunded(bigint),
  public.admin_mark_sourced(bigint[]), private.admin_mark_sourced(bigint[]),
  public.sales_since(timestamptz)
  to authenticated;
grant execute on function
  public.place_order(jsonb), private.place_order(jsonb),
  public.start_payment(uuid, text, text, int), private.start_payment(uuid, text, text, int),
  public.confirm_payment(text, text, text, int), private.confirm_payment(text, text, text, int)
  to service_role;

alter table private.admin_emails enable row level security;
alter table private.admins enable row level security;

do $$
declare t text; v_read text;
begin
  foreach t in array array['categories', 'products', 'product_images', 'product_sourcing', 'store_settings',
    'delivery_methods', 'policies', 'coupons', 'orders', 'order_items', 'order_events', 'payments', 'reviews'] loop
    execute format('alter table public.%I enable row level security', t);
    v_read := case t
      when 'categories' then 'true'
      when 'store_settings' then 'true'
      when 'products' then 'status = ''active'' or (select private.is_admin())'
      when 'product_images' then '(select private.is_admin()) or exists (select 1 from public.products p where p.id = product_id and p.status = ''active'')'
      when 'delivery_methods' then 'active or (select private.is_admin())'
      when 'policies' then 'published or (select private.is_admin())'
      when 'reviews' then 'status = ''published'' or (select private.is_admin())'
      else '(select private.is_admin())' end;
    execute format('create policy "read" on public.%I for select to %s using (%s)', t,
      case when v_read = '(select private.is_admin())' then 'authenticated' else 'anon, authenticated' end, v_read);
    execute format('create policy "admin insert" on public.%I for insert to authenticated with check ((select private.is_admin()))', t);
    execute format('create policy "admin update" on public.%I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
    execute format('create policy "admin delete" on public.%I for delete to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- product photos

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

create policy "admin reads product images" on storage.objects for select to authenticated
  using (bucket_id = 'product-images' and (select private.is_admin()));
create policy "admin adds product images" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and (select private.is_admin()));
create policy "admin removes product images" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and (select private.is_admin()));

-- ---------------------------------------------------------------- starting content

insert into public.delivery_methods (name, description, price, free_above, min_days, max_days, position) values
  ('Standard delivery', 'Tracked courier', 7900, 99900, 4, 8, 0);

-- Drafts for the owner to finish. They stay hidden until published in the admin.
insert into public.policies (slug, title, position, body) values
  ('about', 'About us', 0, 'We sell die-cast model cars and other collectables, delivered across India.

[Say who runs the store, where you are based, and why you started it.]'),
  ('returns', 'Refunds and cancellations', 1, 'You can cancel an order for a full refund until it is shipped.

If an item arrives damaged or is not what you ordered, contact us within [7] days of delivery with photos of the item and its packaging. We will replace it or refund you.

Approved refunds go back to the payment method you used, within [5 to 7] working days.

[Say whether you accept returns when a customer changes their mind, and who pays the return postage.]'),
  ('shipping', 'Shipping', 2, 'We deliver across India. The delivery time and price are shown at checkout before you pay.

Once your order ships, your order page shows the courier and tracking number.

[Say where orders ship from. If a supplier abroad ships directly, say so here and state the longer delivery time.]'),
  ('privacy', 'Privacy', 3, 'We collect your name, email, phone number and address so we can deliver your order and contact you about it.

Payments are handled by Razorpay. We do not see or store your card details.

We share your name, address and phone number with the courier or supplier who delivers your order. We do not sell your details.

To see, correct or delete your details, contact us.'),
  ('terms', 'Terms of sale', 4, 'By placing an order you agree to these terms.

Prices are in Indian rupees. Your order is confirmed once your payment is received.

If we cannot supply an item you paid for, we will refund it in full.

[Add your legal business name, GSTIN if you have one, and the city whose courts handle disputes.]');

insert into public.categories (name, slug, position) values
  ('Cars', 'cars', 0), ('Bikes', 'bikes', 1), ('Trucks and utility', 'trucks', 2), ('Display and accessories', 'accessories', 3);

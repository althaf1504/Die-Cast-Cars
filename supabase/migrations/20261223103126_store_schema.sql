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

-- Percentage discounts, product videos, RC cars, customer accounts and WhatsApp opt-in.

-- ---------------------------------------------------------------- products

alter table public.products
  add column discount_percent int not null default 0 check (discount_percent between 0 and 100),
  -- the colour the store lights up in for this product
  add column accent text not null default '' check (accent = '' or accent ~ '^#[0-9a-f]{6}$');

-- Discounted prices land on whole rupees. Without a discount the price is exactly what the owner typed.
create or replace function public.current_price(p public.products) returns int
language sql stable set search_path = '' as $$
  select case
    when p.discount_percent > 0
     and (p.sale_starts_at is null or p.sale_starts_at <= now())
     and (p.sale_ends_at is null or p.sale_ends_at > now())
    then least(p.price, (round(p.price::numeric * (100 - p.discount_percent) / 10000) * 100)::int)
    else p.price end;
$$;
alter table public.products drop column sale_price;

alter table public.product_images
  add column kind text not null default 'image' check (kind in ('image', 'video')),
  -- true when the photo has a white background, so the store can put its own colour behind the car
  add column plain boolean not null default false;

update public.categories set position = position + 1 where position >= 1;
insert into public.categories (name, slug, position) values ('RC cars', 'rc-cars', 1);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-videos', 'product-videos', true, 52428800, array['video/mp4', 'video/webm', 'video/quicktime']);
create policy "admin reads product videos" on storage.objects for select to authenticated
  using (bucket_id = 'product-videos' and (select private.is_admin()));
create policy "admin adds product videos" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-videos' and (select private.is_admin()));
create policy "admin removes product videos" on storage.objects for delete to authenticated
  using (bucket_id = 'product-videos' and (select private.is_admin()));

-- ---------------------------------------------------------------- admins

-- Shoppers can now create logins, so being an admin depends only on the user id.
-- An email address on a list would let whoever registers it first take over the store.
drop trigger sync_admin on auth.users;
drop function private.sync_admin();
drop table private.admin_emails;

-- ---------------------------------------------------------------- customer accounts

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (length(name) <= 120),
  phone text not null default '' check (phone = '' or phone ~ '^\+?[0-9]{8,15}$'),
  whatsapp_ok boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.profiles
  for each row execute function private.touch_updated_at();

create table public.addresses (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null default '' check (length(label) <= 40),
  name text not null check (length(name) between 1 and 120),
  phone text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  address_line1 text not null check (length(address_line1) between 3 and 200),
  address_line2 text not null default '' check (length(address_line2) <= 200),
  city text not null check (length(city) between 1 and 100),
  state text not null check (length(state) between 1 and 100),
  postal_code text not null check (length(postal_code) between 3 and 12),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index addresses_user_idx on public.addresses (user_id);

create function private.limit_addresses() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 1));
  if (select count(*) from public.addresses where user_id = new.user_id) >= 10 then
    raise exception 'You can save up to 10 addresses. Remove one first.' using errcode = 'P0001';
  end if;
  -- The first address is the one checkout starts with.
  if not exists (select 1 from public.addresses where user_id = new.user_id) then
    new.is_default := true;
  end if;
  return new;
end $$;
create trigger limit_addresses before insert on public.addresses
  for each row execute function private.limit_addresses();

create function public.set_default_address(p_id bigint) returns void
language sql set search_path = '' as $$
  update public.addresses set is_default = (id = p_id) where user_id = (select auth.uid());
$$;

alter table public.profiles enable row level security;
alter table public.addresses enable row level security;
revoke all on public.profiles, public.addresses from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.addresses to authenticated;
create policy "own profile" on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own addresses" on public.addresses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- orders

alter table public.orders
  add column user_id uuid references auth.users (id) on delete set null,
  add column whatsapp_ok boolean not null default false,
  drop constraint orders_subtotal_check,
  add constraint orders_subtotal_check check (subtotal >= 0);
create index orders_user_idx on public.orders (user_id, created_at desc) where user_id is not null;
alter table public.order_items
  drop constraint order_items_unit_price_check,
  add constraint order_items_unit_price_check check (unit_price >= 0);

-- A shopper's own orders, without the owner's private notes.
create function private.my_orders() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(o.row order by o.created_at desc), '[]') from (
    select o.created_at, jsonb_build_object(
      'number', o.number, 'token', o.access_token, 'status', o.status, 'payment_status', o.payment_status,
      'total', o.total, 'created_at', o.created_at,
      'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'image_url', i.image_url, 'quantity', i.quantity) order by i.id)
                  from public.order_items i where i.order_id = o.id)) as row
      from public.orders o
     where o.user_id = (select auth.uid())
     order by o.created_at desc limit 100) o;
$$;

-- Holding the private link proves the order is theirs. Matching emails would not: they may be unconfirmed.
create function private.claim_order(p_token uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in first.' using errcode = 'P0001'; end if;
  update public.orders set user_id = (select auth.uid()) where access_token = p_token and user_id is null;
  if not found and not exists (select 1 from public.orders where access_token = p_token and user_id = (select auth.uid())) then
    raise exception 'This order is already saved to another account.' using errcode = 'P0001';
  end if;
end $$;

create function public.my_orders() returns jsonb
language sql stable set search_path = '' as $$ select private.my_orders(); $$;
create function public.claim_order(p_token uuid) returns void
language sql set search_path = '' as $$ select private.claim_order(p_token); $$;

revoke execute on function private.limit_addresses(), private.my_orders(), private.claim_order(uuid),
  public.my_orders(), public.claim_order(uuid), public.set_default_address(bigint) from public, anon, authenticated;
grant execute on function private.my_orders(), private.claim_order(uuid),
  public.my_orders(), public.claim_order(uuid), public.set_default_address(bigint) to authenticated;

-- ---------------------------------------------------------------- changed checkout functions
-- quote: videos are never an item's picture. place_order: account, WhatsApp choice, orders with nothing to pay.
-- cancel_locked and admin_update_order: no refund is due when nothing was paid. get_order: whether it is saved.

create or replace function private.quote(p jsonb) returns jsonb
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
           'image_url', (select url from public.product_images im where im.product_id = pr.id and im.kind = 'image'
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

create or replace function private.place_order(p jsonb) returns jsonb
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
        and (status = 'pending_payment' or total = 0)) >= 5 then
    raise exception 'There are several recent orders for this phone number. Finish paying for one, or try again later.'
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

  -- Nothing to pay is fine, but the payment provider refuses amounts under 1 rupee.
  if (q ->> 'total')::int between 1 and 99 then
    raise exception 'An order has to come to at least 1 rupee to be paid online.' using errcode = 'P0001';
  end if;

  v_bytes := extensions.gen_random_bytes(9);
  select 'DC-' || string_agg(substr(v_alphabet, get_byte(v_bytes, n) % 32 + 1, 1), '' order by n)
    into v_number from generate_series(0, 8) n;

  insert into public.orders (number, idempotency_key, user_id, whatsapp_ok, status, payment_status,
    customer_name, email, phone, address_line1, address_line2, city, state, postal_code, country,
    subtotal, discount, delivery_fee, coupon_id, coupon_code,
    delivery_name, delivery_min_days, delivery_max_days)
  values (v_number, (p ->> 'idempotency_key')::uuid, (p ->> 'user_id')::uuid,
    coalesce((p ->> 'whatsapp_ok')::boolean, false),
    case when (q ->> 'total')::int = 0 then 'confirmed' else 'pending_payment' end,
    case when (q ->> 'total')::int = 0 then 'paid' else 'unpaid' end,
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

create or replace function private.cancel_locked(p_order public.orders, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.products pr set stock = pr.stock + (oi.quantity - oi.to_source)
    from public.order_items oi
   where oi.order_id = p_order.id and pr.id = oi.product_id;
  if p_order.coupon_id is not null then
    update public.coupons set used_count = greatest(used_count - 1, 0) where id = p_order.coupon_id;
  end if;
  update public.orders set status = 'cancelled',
    payment_status = case when payment_status = 'paid' and total > 0 then 'refund_due' else 'void' end
   where id = p_order.id;
  insert into public.order_events (order_id, status, note) values (p_order.id, 'cancelled', p_note);
end $$;

create or replace function private.get_order(p_token uuid) returns jsonb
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
    'created_at', o.created_at, 'saved', o.user_id is not null, 'delivered_at', o.delivered_at,
    'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'image_url', i.image_url,
        'slug', p.slug, 'unit_price', i.unit_price, 'quantity', i.quantity,
        'review', (select jsonb_build_object('rating', r.rating, 'title', r.title, 'body', r.body)
                     from public.reviews r where r.order_item_id = i.id)) order by i.id)
      from public.order_items i join public.products p on p.id = i.product_id where i.order_id = o.id),
    'events', (select jsonb_agg(jsonb_build_object('status', e.status, 'note', e.note, 'at', e.created_at)
        order by e.created_at, e.id) from public.order_events e where e.order_id = o.id))
  from public.orders o where o.access_token = p_token;
$$;

create or replace function private.admin_update_order(p_id bigint, p_status text, p_note text,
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
      when p_status = 'returned' and payment_status = 'paid' and total > 0 then 'refund_due'
      else payment_status end
   where id = p_id;
  if p_status = 'returned' and p_restock then
    update public.products pr set stock = pr.stock + oi.quantity
      from public.order_items oi where oi.order_id = p_id and pr.id = oi.product_id;
  end if;
  insert into public.order_events (order_id, status, note) values (p_id, p_status, coalesce(p_note, ''));
end $$;

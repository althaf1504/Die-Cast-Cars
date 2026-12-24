-- Set discount, gift wrapping, the offer on the tow truck, and a queue of order emails.

alter table public.store_settings
  -- percent off when an order completes a series; 0 turns it off
  add column set_discount int not null default 5 check (set_discount between 0 and 90),
  add column gift_on boolean not null default false,
  add column gift_price int not null default 4900 check (gift_price between 0 and 1000000),
  add column truck_coupon_id bigint references public.coupons (id) on delete set null;

alter table public.orders
  add column set_discount int not null default 0 check (set_discount >= 0),
  add column gift boolean not null default false,
  add column gift_fee int not null default 0 check (gift_fee >= 0),
  add column gift_note text not null default '' check (length(gift_note) <= 300),
  add constraint orders_discounts_check check (discount + set_discount <= subtotal);
alter table public.orders
  alter column total set expression as (subtotal - discount - set_discount + delivery_fee + gift_fee);

-- ---------------------------------------------------------------- complete the set

-- The series a cart has started. A set is every car of a series that is on sale, less the ones the shopper already
-- received. `saving` counts once all of them are in the cart; until then `missing` says what to add.
create function private.cart_sets(p_items jsonb, p_user uuid, p_percent int) returns jsonb
language sql stable security definer set search_path = '' as $$
  with cart as (
    select (i ->> 'product_id')::bigint as id, (i ->> 'quantity')::int as quantity from jsonb_array_elements(p_items) i),
  owned as (
    select distinct i.product_id as id from public.orders o join public.order_items i on i.order_id = o.id
     where o.user_id = p_user and o.status = 'delivered'),
  cars as (
    select p.id, p.name, p.slug, p.series, public.current_price(p) as price, p.stock > 0 or p.sell_without_stock as can_buy,
           coalesce(cart.quantity, 0) as quantity, owned.id is not null as mine
      from public.products p left join cart on cart.id = p.id left join owned on owned.id = p.id
     where p.status = 'active' and p.series <> '' and (p.launch_at is null or p.launch_at <= now())
       and lower(p.series) in (select lower(x.series) from public.products x join cart c on c.id = x.id)),
  sets as (
    select min(series) as series, min(quantity) as whole_sets, sum(price)::bigint as whole,
           coalesce(sum(price) filter (where not mine), 0)::bigint as rest,
           count(*) filter (where quantity = 0 and not mine) as gaps,
           coalesce(bool_and(can_buy) filter (where quantity = 0 and not mine), true) as can_fill,
           coalesce(jsonb_agg(jsonb_build_object('product_id', id, 'name', name, 'slug', slug, 'unit_price', price,
             'image_url', (select url from public.product_images im where im.product_id = cars.id and im.kind = 'image'
                            order by position, im.id limit 1)) order by id) filter (where quantity = 0 and not mine), '[]') as missing
      from cars group by lower(series) having count(*) > 1)
  select coalesce(jsonb_agg(jsonb_build_object('series', series, 'complete', gaps = 0, 'missing', missing,
           -- whole rupees, rounded down
           'saving', (case when whole_sets > 0 then whole * whole_sets else rest end) * p_percent / 10000 * 100) order by gaps, series), '[]')
    from sets where p_percent > 0 and can_fill and (whole_sets > 0 or rest > 0);
$$;

-- quote: the set discount or the coupon, whichever is better, and gift wrapping.
create or replace function private.quote(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_items jsonb; v_subtotal bigint; v_count int; v_wanted int; v_bad text;
  v_method public.delivery_methods; v_coupon public.coupons;
  v_discount int := 0; v_delivery int; v_code text;
  v_used int; v_launch timestamptz; v_min int; v_max int; v_extra int := 0;
  v_settings public.store_settings; v_sets jsonb; v_set int; v_set_delivery int; v_unused text;
  v_gift boolean := coalesce((p ->> 'gift')::boolean, false);
begin
  select * into v_settings from public.store_settings;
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
  select pr.name, pr.launch_at into v_bad, v_launch
    from jsonb_array_elements(p -> 'items') i
    join public.products pr on pr.id = (i ->> 'product_id')::bigint
   where pr.launch_at > now() order by pr.launch_at desc limit 1;
  if v_bad is not null then
    raise exception '% goes on sale on %.', v_bad, to_char(v_launch at time zone 'Asia/Kolkata', 'FMDD Mon, FMHH12:MI am')
      using errcode = 'P0001';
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

  -- Days are counted from the shopper's PIN code. Until it is known, the range covers all of India.
  v_min := v_method.min_days; v_max := v_method.max_days;
  if v_method.by_pin then
    select coalesce(min(z.min_days), v_min), coalesce(max(z.max_days), v_max) into v_min, v_max
      from public.delivery_zones z
     where coalesce(p ->> 'postal_code', '') !~ '^[1-9][0-9]{5}$'
        or z.id = public.delivery_zone(p ->> 'postal_code');
  end if;
  if exists (select 1 from jsonb_array_elements(p -> 'items') i
               join public.products pr on pr.id = (i ->> 'product_id')::bigint
              where pr.stock < (i ->> 'quantity')::int) then
    v_extra := v_settings.supplier_days;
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

  -- A set discount and a coupon do not add up. The shopper gets whichever makes the order cheaper.
  v_sets := private.cart_sets(v_items, (p ->> 'user_id')::uuid, v_settings.set_discount);
  select coalesce(sum((s ->> 'saving')::int), 0) into v_set
    from jsonb_array_elements(v_sets) s where (s ->> 'complete')::boolean;
  if v_set > 0 then
    v_set_delivery := case when v_subtotal - v_set >= v_method.free_above then 0 else v_method.price end;
    if v_coupon.id is null or v_set_delivery - v_set <= v_delivery - v_discount then
      v_unused := v_coupon.code; v_coupon := null; v_discount := 0; v_delivery := v_set_delivery;
    else
      v_set := 0;
    end if;
  end if;

  if v_gift and not v_settings.gift_on then
    raise exception 'Gift wrapping is not available right now. Untick it to continue.' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'items', v_items, 'subtotal', v_subtotal, 'discount', v_discount,
    'delivery_fee', v_delivery,
    'set_discount', v_set, 'sets', v_sets, 'coupon_unused', v_unused,
    'gift', v_gift, 'gift_fee', case when v_gift then v_settings.gift_price else 0 end,
    'total', v_subtotal - v_discount - v_set + v_delivery + case when v_gift then v_settings.gift_price else 0 end,
    'coupon_id', v_coupon.id, 'coupon_code', v_coupon.code,
    'delivery_method_id', v_method.id, 'delivery_name', v_method.name,
    'free_above', v_method.free_above,
    'min_days', v_min + v_extra, 'max_days', v_max + v_extra);
end $$;

-- Who is asking comes from the login, never from what was sent.
create or replace function public.quote_order(p jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select private.quote(p || jsonb_build_object('user_id', (select auth.uid())));
$$;

-- place_order and get_order: the same new lines.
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
    delivery_name, delivery_min_days, delivery_max_days, set_discount, gift, gift_fee, gift_note)
  values (v_number, (p ->> 'idempotency_key')::uuid, (p ->> 'user_id')::uuid,
    coalesce((p ->> 'whatsapp_ok')::boolean, false),
    case when (q ->> 'total')::int = 0 then 'confirmed' else 'pending_payment' end,
    case when (q ->> 'total')::int = 0 then 'paid' else 'unpaid' end,
    trim(p ->> 'name'), v_email, v_phone, trim(p ->> 'address_line1'),
    trim(coalesce(p ->> 'address_line2', '')), trim(p ->> 'city'), trim(p ->> 'state'),
    trim(p ->> 'postal_code'), coalesce(p ->> 'country', 'IN'),
    (q ->> 'subtotal')::int, (q ->> 'discount')::int, (q ->> 'delivery_fee')::int,
    (q ->> 'coupon_id')::bigint, q ->> 'coupon_code',
    q ->> 'delivery_name', (q ->> 'min_days')::int, (q ->> 'max_days')::int,
    (q ->> 'set_discount')::int, (q ->> 'gift')::boolean, (q ->> 'gift_fee')::int,
    case when (q ->> 'gift')::boolean then trim(coalesce(p ->> 'gift_note', '')) else '' end)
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
    'set_discount', o.set_discount, 'gift', o.gift, 'gift_fee', o.gift_fee, 'gift_note', o.gift_note,
    'delivery_name', o.delivery_name, 'min_days', o.delivery_min_days, 'max_days', o.delivery_max_days,
    'courier', o.courier, 'tracking_number', o.tracking_number, 'tracking_url', o.tracking_url,
    'created_at', o.created_at, 'saved', o.user_id is not null, 'delivered_at', o.delivered_at,
    'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'image_url', i.image_url,
        'plain', exists (select 1 from public.product_images im where im.product_id = i.product_id and im.url = i.image_url and im.plain),
        'slug', p.slug, 'unit_price', i.unit_price, 'quantity', i.quantity,
        'review', (select jsonb_build_object('rating', r.rating, 'title', r.title, 'body', r.body)
                     from public.reviews r where r.order_item_id = i.id)) order by i.id)
      from public.order_items i join public.products p on p.id = i.product_id where i.order_id = o.id),
    'events', (select jsonb_agg(jsonb_build_object('status', e.status, 'note', e.note, 'at', e.created_at)
        order by e.created_at, e.id) from public.order_events e where e.order_id = o.id))
  from public.orders o where o.access_token = p_token;
$$;

-- my_garage: what the missing cars cost, and whether they can be bought.
create or replace function private.my_garage() returns jsonb
language sql stable security definer set search_path = '' as $$
  with owned as (
    select i.product_id, sum(i.quantity)::int as quantity, min(o.delivered_at) as since
      from public.orders o join public.order_items i on i.order_id = o.id
     where o.user_id = (select auth.uid()) and o.status = 'delivered'
     group by i.product_id),
  started as (
    select distinct lower(p.series) as series from owned join public.products p on p.id = owned.product_id where p.series <> ''),
  shown as (
    select p as car, p.*, owned.quantity, owned.since from public.products p left join owned on owned.product_id = p.id
     where owned.product_id is not null
        or (p.status = 'active' and lower(p.series) in (select series from started)))
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'slug', s.slug, 'series', s.series, 'accent', s.accent,
      'on_sale', s.status = 'active',
      'price', public.current_price(s.car), 'soon', coalesce(s.launch_at > now(), false), 'can_buy', s.stock > 0 or s.sell_without_stock, 'quantity', coalesce(s.quantity, 0), 'since', s.since,
      'photo', (select jsonb_build_object('url', url, 'plain', plain) from public.product_images im
                 where im.product_id = s.id and im.kind = 'image' order by position, id limit 1))
      order by s.since nulls last, s.created_at, s.id), '[]')
    from shown s;
$$;

-- ---------------------------------------------------------------- the offer on the tow truck

-- The coupon the owner put on the truck, only while it works. Putting it there makes its code public.
create function private.truck_offer() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', c.code, 'kind', c.kind, 'value', c.value, 'min_subtotal', c.min_subtotal, 'max_discount', c.max_discount)
    from public.store_settings s join public.coupons c on c.id = s.truck_coupon_id
   where c.active and (c.starts_at is null or c.starts_at <= now()) and (c.ends_at is null or c.ends_at > now())
     and (c.usage_limit is null or c.used_count < c.usage_limit);
$$;
create function public.truck_offer() returns jsonb
language sql stable set search_path = '' as $$ select private.truck_offer(); $$;

-- ---------------------------------------------------------------- order emails

-- One row for each message an order should send. The store sends them; a row is written with the order's own change,
-- so nothing is lost if sending fails, and the key makes a second copy impossible.
create table public.order_emails (
  order_id bigint not null references public.orders (id) on delete cascade,
  kind text not null check (kind in ('confirmed', 'shipped')),
  created_at timestamptz not null default now(),
  tried_at timestamptz,
  attempts int not null default 0,
  sent_at timestamptz,
  error text not null default '',
  primary key (order_id, kind)
);
create index order_emails_waiting_idx on public.order_emails (created_at) where sent_at is null;
alter table public.order_emails enable row level security;
revoke all on public.order_emails from anon, authenticated;
grant select on public.order_emails to authenticated;
create policy "read" on public.order_emails for select to authenticated using ((select private.is_admin()));

create function private.queue_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.order_emails (order_id, kind) values (new.id, new.status) on conflict do nothing;
  return null;
end $$;
create trigger queue_email_new after insert on public.orders
  for each row when (new.status in ('confirmed', 'shipped')) execute function private.queue_email();
create trigger queue_email_moved after update of status on public.orders
  for each row when (new.status in ('confirmed', 'shipped') and old.status <> new.status) execute function private.queue_email();

-- Hands out what is waiting, each row to one caller at a time. News older than two days is no longer news, so
-- connecting a mail service later does not write to people about old orders.
create function private.claim_emails() returns jsonb
language sql security definer set search_path = '' as $$
  with due as (
    select e.order_id, e.kind from public.order_emails e join public.orders o on o.id = e.order_id
     where e.sent_at is null and e.attempts < 6 and e.created_at > now() - interval '2 days'
       and (e.tried_at is null or e.tried_at < now() - interval '2 minutes')
       and case e.kind when 'confirmed' then o.status in ('confirmed', 'processing')
                       else o.status in ('shipped', 'out_for_delivery', 'delivered') end
     order by e.created_at limit 20 for update of e skip locked),
  mine as (
    update public.order_emails e set tried_at = now(), attempts = attempts + 1
      from due where e.order_id = due.order_id and e.kind = due.kind returning e.order_id, e.kind)
  select coalesce(jsonb_agg(jsonb_build_object('order_id', o.id, 'kind', mine.kind, 'order', private.get_order(o.access_token))), '[]')
    from mine join public.orders o on o.id = mine.order_id;
$$;
create function private.finish_email(p_order_id bigint, p_kind text, p_error text) returns void
language sql security definer set search_path = '' as $$
  update public.order_emails set sent_at = case when p_error = '' then now() end, error = left(p_error, 300)
   where order_id = p_order_id and kind = p_kind and sent_at is null;
$$;
create function public.claim_emails() returns jsonb
language sql set search_path = '' as $$ select private.claim_emails(); $$;
create function public.finish_email(p_order_id bigint, p_kind text, p_error text) returns void
language sql set search_path = '' as $$ select private.finish_email(p_order_id, p_kind, p_error); $$;

revoke execute on function private.cart_sets(jsonb, uuid, int), private.truck_offer(), public.truck_offer(), private.queue_email(),
  private.claim_emails(), private.finish_email(bigint, text, text), public.claim_emails(), public.finish_email(bigint, text, text)
  from public, anon, authenticated;
grant execute on function private.truck_offer(), public.truck_offer() to anon, authenticated, service_role;
grant execute on function private.claim_emails(), private.finish_email(bigint, text, text),
  public.claim_emails(), public.finish_email(bigint, text, text) to service_role;

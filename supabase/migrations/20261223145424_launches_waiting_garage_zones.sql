-- Launch dates, actual size, series and a customer's garage, waiting lists, and delivery days by PIN code.

-- ---------------------------------------------------------------- products

alter table public.products
  add column length_mm int check (length_mm between 5 and 5000),
  add column series text not null default '' check (length(series) <= 80),
  -- shown with a countdown until then, and sold from then on
  add column launch_at timestamptz,
  -- the store promises that the quantity it shows for a launch is real
  add constraint launch_has_stock check (launch_at is null or not sell_without_stock);
create index products_series_idx on public.products (lower(series)) where series <> '';
create index products_launch_idx on public.products (launch_at) where launch_at is not null;

-- ---------------------------------------------------------------- delivery days by PIN code

create table public.delivery_zones (
  id bigint generated always as identity primary key,
  name text not null check (length(name) between 1 and 80),
  -- PIN codes starting with any of these. The longest match wins; the zone with none takes the rest.
  prefixes text[] not null default '{}' check (array_to_string(prefixes, ',') ~ '^([1-9][0-9]{0,5}(,[1-9][0-9]{0,5})*)?$'),
  min_days int not null check (min_days >= 0),
  max_days int not null check (max_days <= 90),
  position int not null default 0,
  check (max_days >= min_days)
);

-- Counted from Ahmedabad, packing included. These are estimates for the owner to correct, not courier promises.
insert into public.delivery_zones (name, prefixes, min_days, max_days, position) values
  ('Ahmedabad', '{380,3823,3824}', 2, 3, 0),
  ('Gujarat', '{36,37,38,39}', 3, 4, 1),
  ('Big cities', '{110,121,122,141,160,201,208,226,302,400,411,422,440,452,462,500,530,560,600,641,682,700,751,800}', 4, 6, 2),
  ('Other towns', '{}', 5, 8, 3),
  ('North-East, Jammu and Kashmir, Ladakh and islands', '{18,19,737,744,78,79,68255,9}', 7, 12, 4);

create function public.delivery_zone(p_pin text) returns bigint
language sql stable set search_path = '' as $$
  select z.id from public.delivery_zones z
    left join lateral (select max(length(x)) as size from unnest(z.prefixes) x where starts_with(p_pin, x)) m on true
   where m.size is not null or z.prefixes = '{}'
   order by m.size desc nulls last, z.position, z.id limit 1;
$$;

alter table public.delivery_methods add column by_pin boolean not null default false;
update public.delivery_methods set by_pin = true where name = 'Standard delivery';
alter table public.store_settings
  -- added when an item has to be bought from the supplier first
  add column supplier_days int not null default 0 check (supplier_days between 0 and 60);

-- What a product page tells someone who types their PIN code. The first delivery option is the usual one.
create function public.delivery_estimate(p_pin text, p_product_id bigint) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('min_days', case when m.by_pin then z.min_days else m.min_days end + extra.days,
                            'max_days', case when m.by_pin then z.max_days else m.max_days end + extra.days)
    from (select * from public.delivery_methods where active order by position, id limit 1) m
    join public.delivery_zones z on z.id = public.delivery_zone(p_pin)
    cross join lateral (select case when exists (select 1 from public.products where id = p_product_id and stock < 1)
                               then (select supplier_days from public.store_settings) else 0 end as days) extra
   where p_pin ~ '^[1-9][0-9]{5}$';
$$;

alter table public.delivery_zones enable row level security;
revoke all on public.delivery_zones from anon, authenticated;
grant select on public.delivery_zones to anon, authenticated;
grant update (name, prefixes, min_days, max_days) on public.delivery_zones to authenticated;
create policy "read" on public.delivery_zones for select to anon, authenticated using (true);
create policy "admin update" on public.delivery_zones for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ---------------------------------------------------------------- waiting lists

create table public.stock_alerts (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products (id) on delete cascade,
  phone text not null check (phone ~ '^\+91[6-9][0-9]{9}$'),
  created_at timestamptz not null default now(),
  told_at timestamptz
);
create unique index stock_alerts_once_idx on public.stock_alerts (product_id, phone) where told_at is null;
create index stock_alerts_phone_idx on public.stock_alerts (phone) where told_at is null;

-- Open to everyone, so it never says whether a number was already on the list, and it is capped.
create function private.ask_for_alert(p_product_id bigint, p_phone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.products where id = p_product_id and status = 'active'
                    and (launch_at > now() or (stock < 1 and not sell_without_stock))) then
    raise exception 'This one can be bought right now. Reload the page to see it.' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_phone, 2));
  if (select count(*) from public.stock_alerts where phone = p_phone and told_at is null) >= 20
     or (select count(*) from public.stock_alerts where product_id = p_product_id and told_at is null) >= 5000 then
    raise exception 'That number is waiting for a lot of cars already. Contact us instead.' using errcode = 'P0001';
  end if;
  insert into public.stock_alerts (product_id, phone) values (p_product_id, p_phone) on conflict do nothing;
end $$;
create function public.ask_for_alert(p_product_id bigint, p_phone text) returns void
language sql set search_path = '' as $$ select private.ask_for_alert(p_product_id, p_phone); $$;

create view public.waiting_counts with (security_invoker = true) as
  select p.id as product_id, p.name, p.slug, p.stock, count(*)::int as people,
         (p.status = 'active' and (p.launch_at is null or p.launch_at <= now()) and (p.stock > 0 or p.sell_without_stock)) as ready
    from public.stock_alerts a join public.products p on p.id = a.product_id
   where a.told_at is null group by p.id;

alter table public.stock_alerts enable row level security;
revoke all on public.stock_alerts, public.waiting_counts from anon, authenticated;
grant select, delete on public.stock_alerts to authenticated;
grant update (told_at) on public.stock_alerts to authenticated;
grant select on public.waiting_counts to authenticated;
create policy "read" on public.stock_alerts for select to authenticated using ((select private.is_admin()));
create policy "admin update" on public.stock_alerts for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin delete" on public.stock_alerts for delete to authenticated using ((select private.is_admin()));

-- Numbers are kept only for as long as they are needed.
select cron.schedule('forget-told-alerts', '17 3 * * *',
  $$delete from public.stock_alerts where told_at < now() - interval '30 days' or created_at < now() - interval '1 year'$$);
update public.policies set body = body || E'\n\nIf you ask us to tell you when a car is available, we use your WhatsApp number only for that message. We delete it within 30 days of telling you, or after a year if the car never arrives.'
 where slug = 'privacy' and not published;

-- ---------------------------------------------------------------- a customer's garage

-- Cars that were delivered to them, and the ones on sale that would complete a series they have started.
create function private.my_garage() returns jsonb
language sql stable security definer set search_path = '' as $$
  with owned as (
    select i.product_id, sum(i.quantity)::int as quantity, min(o.delivered_at) as since
      from public.orders o join public.order_items i on i.order_id = o.id
     where o.user_id = (select auth.uid()) and o.status = 'delivered'
     group by i.product_id),
  started as (
    select distinct lower(p.series) as series from owned join public.products p on p.id = owned.product_id where p.series <> ''),
  shown as (
    select p.*, owned.quantity, owned.since from public.products p left join owned on owned.product_id = p.id
     where owned.product_id is not null
        or (p.status = 'active' and lower(p.series) in (select series from started)))
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'slug', s.slug, 'series', s.series, 'accent', s.accent,
      'on_sale', s.status = 'active', 'quantity', coalesce(s.quantity, 0), 'since', s.since,
      'photo', (select jsonb_build_object('url', url, 'plain', plain) from public.product_images im
                 where im.product_id = s.id and im.kind = 'image' order by position, id limit 1))
      order by s.since nulls last, s.created_at, s.id), '[]')
    from shown s;
$$;
create function public.my_garage() returns jsonb
language sql stable set search_path = '' as $$ select private.my_garage(); $$;

revoke execute on function public.delivery_zone(text), public.delivery_estimate(text, bigint),
  private.ask_for_alert(bigint, text), public.ask_for_alert(bigint, text), private.my_garage(), public.my_garage()
  from public, anon, authenticated;
grant execute on function public.delivery_zone(text), public.delivery_estimate(text, bigint),
  private.ask_for_alert(bigint, text), public.ask_for_alert(bigint, text) to anon, authenticated, service_role;
grant execute on function private.my_garage(), public.my_garage() to authenticated;

-- ---------------------------------------------------------------- changed checkout function
-- quote: refuses cars before their launch, counts days from the PIN code, and says when delivery becomes free.

create or replace function private.quote(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_items jsonb; v_subtotal bigint; v_count int; v_wanted int; v_bad text;
  v_method public.delivery_methods; v_coupon public.coupons;
  v_discount int := 0; v_delivery int; v_code text;
  v_used int; v_launch timestamptz; v_min int; v_max int; v_extra int := 0;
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
    select supplier_days into v_extra from public.store_settings;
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
    'free_above', v_method.free_above,
    'min_days', v_min + v_extra, 'max_days', v_max + v_extra);
end $$;

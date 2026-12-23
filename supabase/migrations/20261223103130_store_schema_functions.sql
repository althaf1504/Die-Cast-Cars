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

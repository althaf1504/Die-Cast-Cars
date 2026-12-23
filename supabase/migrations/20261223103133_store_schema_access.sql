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

-- Made-up products for local development only. `supabase db reset` loads this; the live store never does.
-- The pictures were rendered for this project; the tailfin car is the public domain (CC0) Khronos ToyCar.
insert into public.products (slug, sku, name, brand, scale, description, category_id, price, discount_percent, stock, sell_without_stock, status, featured, accent, created_at) values
  ('tailfin-cruiser-red', 'SAMPLE-1', 'Tailfin cruiser, candy red', 'Sample', '1:18', 'Die-cast metal body with rubber tyres, free-rolling wheels and a painted interior.', (select id from public.categories where slug = 'cars'), 349900, 15, 4, false, 'active', true, '#d3122e', now() - interval '0 hours'),
  ('trail-buggy-orange', 'SAMPLE-2', 'Trail buggy, blaze orange', 'Sample', '1:10', 'Two-speed gearbox, oil-filled shocks and a 2.4 GHz controller. Runs for about 20 minutes on a charge.', (select id from public.categories where slug = 'rc-cars'), 649900, 0, 12, false, 'active', true, '#ff5a1f', now() - interval '1 hours'),
  ('night-racer-yellow', 'SAMPLE-3', 'Night racer, signal yellow', 'Sample', '1:24', 'Die-cast metal body with rubber tyres, free-rolling wheels and a painted interior.', (select id from public.categories where slug = 'cars'), 189900, 30, 7, false, 'active', true, '#ffc400', now() - interval '2 hours'),
  ('mud-king-pink', 'SAMPLE-4', 'Mud king monster truck', 'Sample', '1:10', 'Two-speed gearbox, oil-filled shocks and a 2.4 GHz controller. Runs for about 20 minutes on a charge.', (select id from public.categories where slug = 'rc-cars'), 899900, 20, 3, false, 'active', true, '#e0218a', now() - interval '3 hours'),
  ('delivery-pickup-teal', 'SAMPLE-5', 'Delivery pickup, lagoon teal', 'Sample', '1:32', 'Die-cast metal body with rubber tyres, free-rolling wheels and a painted interior.', (select id from public.categories where slug = 'trucks'), 119900, 0, 0, true, 'active', false, '#0aa6b8', now() - interval '4 hours'),
  ('tailfin-cruiser-blue', 'SAMPLE-6', 'Tailfin cruiser, cobalt', 'Sample', '1:43', 'Die-cast metal body with rubber tyres, free-rolling wheels and a painted interior.', (select id from public.categories where slug = 'cars'), 89900, 0, 40, false, 'active', false, '#1646ff', now() - interval '5 hours'),
  ('night-racer-red', 'SAMPLE-7', 'Night racer 21, race red', 'Sample', '1:43', 'Die-cast metal body with rubber tyres, free-rolling wheels and a painted interior.', (select id from public.categories where slug = 'cars'), 99900, 0, 0, false, 'active', false, '#e0142c', now() - interval '6 hours'),
  ('dune-buggy-lime', 'SAMPLE-8', 'Dune buggy, lime', 'Sample', '1:16', 'Two-speed gearbox, oil-filled shocks and a 2.4 GHz controller. Runs for about 20 minutes on a charge.', (select id from public.categories where slug = 'rc-cars'), 399900, 10, 25, false, 'active', false, '#8fd916', now() - interval '7 hours'),
  ('tailfin-cruiser-violet', 'SAMPLE-9', 'Tailfin cruiser, violet', 'Sample', '1:64', 'Die-cast metal body with rubber tyres, free-rolling wheels and a painted interior.', (select id from public.categories where slug = 'cars'), 34900, 0, 9, false, 'active', false, '#6a1fd0', now() - interval '8 hours'),
  ('farm-pickup-orange', 'SAMPLE-10', 'Farm pickup, sunset orange', 'Sample', '1:24', 'Die-cast metal body with rubber tyres, free-rolling wheels and a painted interior.', (select id from public.categories where slug = 'trucks'), 159900, 0, 2, false, 'active', false, '#f0561d', now() - interval '9 hours'),
  ('night-racer-blue', 'SAMPLE-11', 'Night racer 5, electric blue', 'Sample', '1:18', 'Die-cast metal body with rubber tyres, free-rolling wheels and a painted interior.', (select id from public.categories where slug = 'cars'), 429900, 0, 15, false, 'active', false, '#1f6bff', now() - interval '10 hours'),
  ('swamp-stomper-green', 'SAMPLE-12', 'Swamp stomper monster truck', 'Sample', '1:12', 'Two-speed gearbox, oil-filled shocks and a 2.4 GHz controller. Runs for about 20 minutes on a charge.', (select id from public.categories where slug = 'rc-cars'), 749900, 0, 18, false, 'active', false, '#17a34a', now() - interval '11 hours');
insert into public.product_images (product_id, url, alt, position, plain)
  select p.id, '/samples/' || p.slug || '-' || n || '.webp', p.name || (array[', front', ', back', ', side'])[n], n, true
    from public.products p, generate_series(1, 3) n;
insert into public.product_images (product_id, url, alt, position, kind)
  select id, '/samples/' || slug || '.webm', name || ', turning on a stand', 4, 'video' from public.products
   where slug in ('tailfin-cruiser-red', 'trail-buggy-orange', 'mud-king-pink');
insert into public.product_sourcing (product_id, supplier_name, supplier_url, cost)
  select id, 'Example Supplier', 'https://example.com', price * 6 / 10 from public.products;
update public.products set series = 'Night Racers' where slug like 'night-racer-%';
update public.products set series = 'Tailfin Cruisers' where slug like 'tailfin-cruiser-%';
update public.products set length_mm = 452 where slug = 'trail-buggy-orange';
update public.products set length_mm = 71 where slug = 'tailfin-cruiser-violet';
update public.products set launch_at = date_trunc('hour', now()) + interval '2 days 5 hours' where slug = 'farm-pickup-orange';

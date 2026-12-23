-- Made-up products for local development only. `supabase db reset` loads this; the live store never does.
with p as (insert into public.products (slug, sku, name, brand, scale, description, category_id, price, sale_price, stock, sell_without_stock, status, featured, created_at)
  values ('grand-tourer-coupe-red', 'SAMPLE-1', 'Grand tourer coupe, red', 'Sample Motors', '1:18', 'Die-cast metal body with rubber tyres and opening doors.', (select id from public.categories where slug = 'cars'), 349900, 299900, 4, false, 'active', true, now() - interval '0 hours') returning id)
insert into public.product_images (product_id, url, alt) select id, '/samples/grand-tourer-coupe-red.svg', 'Grand tourer coupe, red' from p;
with p as (insert into public.products (slug, sku, name, brand, scale, description, category_id, price, sale_price, stock, sell_without_stock, status, featured, created_at)
  values ('rally-hatchback-blue', 'SAMPLE-2', 'Rally hatchback, blue', 'Sample Motors', '1:43', 'Die-cast metal body with rubber tyres and opening doors.', (select id from public.categories where slug = 'cars'), 89900, null, 12, false, 'active', false, now() - interval '1 hours') returning id)
insert into public.product_images (product_id, url, alt) select id, '/samples/rally-hatchback-blue.svg', 'Rally hatchback, blue' from p;
with p as (insert into public.products (slug, sku, name, brand, scale, description, category_id, price, sale_price, stock, sell_without_stock, status, featured, created_at)
  values ('farm-pickup-mustard', 'SAMPLE-3', 'Farm pickup, mustard', 'Tiny Works', '1:32', 'Die-cast metal body with rubber tyres and opening doors.', (select id from public.categories where slug = 'trucks'), 119900, null, 0, true, 'active', false, now() - interval '2 hours') returning id)
insert into public.product_images (product_id, url, alt) select id, '/samples/farm-pickup-mustard.svg', 'Farm pickup, mustard' from p;
with p as (insert into public.products (slug, sku, name, brand, scale, description, category_id, price, sale_price, stock, sell_without_stock, status, featured, created_at)
  values ('forest-patrol-4x4-green', 'SAMPLE-4', 'Forest patrol 4x4, green', 'Tiny Works', '1:24', 'Die-cast metal body with rubber tyres and opening doors.', (select id from public.categories where slug = 'trucks'), 189900, 159900, 2, false, 'active', false, now() - interval '3 hours') returning id)
insert into public.product_images (product_id, url, alt) select id, '/samples/forest-patrol-4x4-green.svg', 'Forest patrol 4x4, green' from p;
with p as (insert into public.products (slug, sku, name, brand, scale, description, category_id, price, sale_price, stock, sell_without_stock, status, featured, created_at)
  values ('sunday-roadster-ivory', 'SAMPLE-5', 'Sunday roadster, ivory', 'Sample Motors', '1:43', 'Die-cast metal body with rubber tyres and opening doors.', (select id from public.categories where slug = 'cars'), 99900, null, 0, false, 'active', false, now() - interval '4 hours') returning id)
insert into public.product_images (product_id, url, alt) select id, '/samples/sunday-roadster-ivory.svg', 'Sunday roadster, ivory' from p;
with p as (insert into public.products (slug, sku, name, brand, scale, description, category_id, price, sale_price, stock, sell_without_stock, status, featured, created_at)
  values ('city-runabout-plum', 'SAMPLE-6', 'City runabout, plum', 'Tiny Works', '1:64', 'Die-cast metal body with rubber tyres and opening doors.', (select id from public.categories where slug = 'cars'), 34900, null, 40, false, 'active', false, now() - interval '5 hours') returning id)
insert into public.product_images (product_id, url, alt) select id, '/samples/city-runabout-plum.svg', 'City runabout, plum' from p;
with p as (insert into public.products (slug, sku, name, brand, scale, description, category_id, price, sale_price, stock, sell_without_stock, status, featured, created_at)
  values ('expedition-wagon-navy', 'SAMPLE-7', 'Expedition wagon, navy', 'Sample Motors', '1:18', 'Die-cast metal body with rubber tyres and opening doors.', (select id from public.categories where slug = 'trucks'), 429900, null, 3, false, 'active', false, now() - interval '6 hours') returning id)
insert into public.product_images (product_id, url, alt) select id, '/samples/expedition-wagon-navy.svg', 'Expedition wagon, navy' from p;
with p as (insert into public.products (slug, sku, name, brand, scale, description, category_id, price, sale_price, stock, sell_without_stock, status, featured, created_at)
  values ('beach-pickup-teal', 'SAMPLE-8', 'Beach pickup, teal', 'Tiny Works', '1:43', 'Die-cast metal body with rubber tyres and opening doors.', (select id from public.categories where slug = 'trucks'), 79900, 69900, 8, true, 'active', false, now() - interval '7 hours') returning id)
insert into public.product_images (product_id, url, alt) select id, '/samples/beach-pickup-teal.svg', 'Beach pickup, teal' from p;
insert into public.product_sourcing (product_id, supplier_name, supplier_url, cost) select id, 'Example Supplier', 'https://example.com', price * 6 / 10 from public.products;

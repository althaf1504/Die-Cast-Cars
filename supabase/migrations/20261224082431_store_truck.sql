-- The tow truck shoppers see. After truck_until (its last day, in India) the store goes back to the usual one.
-- The trucks themselves are listed in shared/trucks.ts.
alter table public.store_settings
  add column truck text not null default 'workhorse' check (truck ~ '^[a-z0-9-]{1,40}$'),
  add column truck_until date;

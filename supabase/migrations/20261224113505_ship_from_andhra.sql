-- Parcels leave from Andhra Pradesh, not Ahmedabad. As before these are estimates, packing included, for the owner to correct.
update public.delivery_zones z set name = n.name, prefixes = n.prefixes::text[], min_days = n.min_days, max_days = n.max_days
  from (values
    (0, 'Andhra Pradesh', '{51,52,53}', 2, 4),
    (1, 'Telangana, Karnataka, Tamil Nadu, Kerala and Odisha', '{50,56,57,58,59,60,61,62,63,64,67,68,69,75,76,77}', 3, 5),
    (2, 'Big cities elsewhere', '{110,121,122,141,160,201,208,226,302,380,400,411,440,452,462,700,800}', 4, 6),
    (3, 'Other towns', '{}', 5, 8),
    (4, 'North-East, Jammu and Kashmir, Ladakh and islands', '{18,19,737,744,78,79,68255,9}', 7, 12)
  ) as n (position, name, prefixes, min_days, max_days)
 where z.position = n.position;

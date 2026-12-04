-- Additive non-destructive upgrade for Ghanaian rental periods
alter table public.properties
  add column if not exists rent_period text not null default 'month'
  check (rent_period in ('month', 'year', 'week'));

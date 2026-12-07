-- ======================= REGION AVAILABILITY & BROWSE PREVIEWS =======================
create or replace function public.public_region_counts()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('region', region, 'count', c)), '[]'::jsonb)
  from (
    select region, count(*) as c
    from public.properties
    where listing_status = 'published'
      and availability_status not in ('rented', 'unavailable')
      and (expires_at is null or expires_at > now())
    group by region
  ) x
$$;

grant execute on function public.public_region_counts() to anon, authenticated;

create or replace function public.get_property_previews(p_limit int default 48)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select p.id, p.title, p.property_type, p.region, p.city, p.district, p.neighbourhood,
           p.monthly_rent, p.utilities_note, p.bedrooms, p.bathrooms,
           p.furnished, p.parking, p.water, p.electricity, p.security,
           p.availability_status, p.landlord_verified, p.is_seed,
           round(p.latitude, 2) as latitude,
           round(p.longitude, 2) as longitude,
           true as is_approx_coords,
           (select i.image_url from public.property_images i where i.property_id = p.id order by i.is_cover desc, i.display_order asc limit 1) as cover_url
    from public.properties p
    where p.listing_status = 'published'
      and (p.expires_at is null or p.expires_at > now())
    order by p.published_at desc nulls last
    limit least(greatest(p_limit, 1), 60)
  ) x
$$;

grant execute on function public.get_property_previews(int) to anon, authenticated;

-- ======================= ONBOARDING TOUR PROGRESS =======================
create table if not exists public.tour_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('visitor', 'tenant', 'landlord', 'admin')),
  tour_version int not null default 1,
  completed boolean not null default false,
  skipped boolean not null default false,
  last_step_id text,
  checklist_dismissed boolean not null default false,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  skipped_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, role, tour_version)
);

create index if not exists idx_tour_progress_user on public.tour_progress(user_id);
create index if not exists idx_tour_progress_role on public.tour_progress(role, tour_version);

create or replace function public.tour_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_tour_progress_updated_at on public.tour_progress;
create trigger trg_tour_progress_updated_at
  before update on public.tour_progress
  for each row execute function public.tour_set_updated_at();

alter table public.tour_progress enable row level security;

drop policy if exists tour_select_own_or_admin on public.tour_progress;
create policy tour_select_own_or_admin
  on public.tour_progress for select
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists tour_insert_own on public.tour_progress;
create policy tour_insert_own
  on public.tour_progress for insert
  with check (user_id = auth.uid());

drop policy if exists tour_update_own on public.tour_progress;
create policy tour_update_own
  on public.tour_progress for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ======================= ADMIN TOUR ANALYTICS RPC =======================
create or replace function public.admin_tour_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  total_started bigint;
  total_completed bigint;
  total_skipped bigint;
  completers_total bigint;
  completers_converted bigint;
  non_completers_total bigint;
  non_completers_converted bigint;
  drop_offs jsonb;
begin
  if not public.is_admin() then
    raise exception 'Forbidden';
  end if;

  select
    count(*),
    count(*) filter (where completed),
    count(*) filter (where skipped and not completed)
  into total_started, total_completed, total_skipped
  from public.tour_progress;

  select coalesce(jsonb_agg(jsonb_build_object('step_id', step_id, 'count', c) order by c desc), '[]'::jsonb)
  into drop_offs
  from (
    select coalesce(last_step_id, 'unknown') as step_id, count(*) as c
    from public.tour_progress
    where not completed
    group by coalesce(last_step_id, 'unknown')
    order by c desc
    limit 10
  ) d;

  with user_outcomes as (
    select
      tp.user_id,
      bool_or(tp.completed) as did_complete,
      (
        exists (
          select 1 from public.payments p
          where p.user_id = tp.user_id and p.status = 'successful'
        )
        or exists (
          select 1 from public.properties pr
          where pr.landlord_id = tp.user_id
            and pr.listing_status in ('pending_approval', 'published')
        )
      ) as converted
    from public.tour_progress tp
    where tp.role in ('tenant', 'landlord')
    group by tp.user_id
  )
  select
    count(*) filter (where did_complete),
    count(*) filter (where did_complete and converted),
    count(*) filter (where not did_complete),
    count(*) filter (where not did_complete and converted)
  into completers_total, completers_converted, non_completers_total, non_completers_converted
  from user_outcomes;

  return jsonb_build_object(
    'total_started', coalesce(total_started, 0),
    'total_completed', coalesce(total_completed, 0),
    'total_skipped', coalesce(total_skipped, 0),
    'in_progress', greatest(0, coalesce(total_started, 0) - coalesce(total_completed, 0) - coalesce(total_skipped, 0)),
    'completion_rate', case when coalesce(total_started, 0) > 0 then round((total_completed::numeric / total_started) * 100, 1) else 0 end,
    'skip_rate', case when coalesce(total_started, 0) > 0 then round((total_skipped::numeric / total_started) * 100, 1) else 0 end,
    'drop_offs', drop_offs,
    'conversion', jsonb_build_object(
      'completers_total', coalesce(completers_total, 0),
      'completers_converted', coalesce(completers_converted, 0),
      'completers_rate', case when coalesce(completers_total, 0) > 0 then round((completers_converted::numeric / completers_total) * 100, 1) else 0 end,
      'non_completers_total', coalesce(non_completers_total, 0),
      'non_completers_converted', coalesce(non_completers_converted, 0),
      'non_completers_rate', case when coalesce(non_completers_total, 0) > 0 then round((non_completers_converted::numeric / non_completers_total) * 100, 1) else 0 end
    )
  );
end;
$$;

grant execute on function public.admin_tour_stats() to authenticated;

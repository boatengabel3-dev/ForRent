-- ForRent / Fie: Standalone Supabase SQL for Google Sign-In & Role Selection
-- Note: This is already included inside supabase/full_setup.sql.
-- Run this in Supabase -> SQL Editor if you want to set up or repair Google Sign-In tables, triggers, RPCs, and RLS policies.

create extension if not exists pgcrypto;

-- 1. Core user tables required for Google Sign-In
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text,
  avatar_url text,
  role text not null default 'tenant' check (role in ('tenant','landlord','admin')),
  role_locked boolean not null default false,
  account_status text not null default 'active' check (account_status in ('active','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists profiles_role_idx on public.profiles(role);

create table if not exists public.tenant_profiles (
  tenant_id uuid primary key references public.profiles(id) on delete cascade,
  preferred_location text,
  preferred_type text,
  budget_min bigint check (budget_min is null or budget_min >= 0),
  budget_max bigint check (budget_max is null or budget_max >= 0),
  bedrooms int check (bedrooms is null or bedrooms between 0 and 20),
  updated_at timestamptz not null default now()
);

create table if not exists public.landlord_profiles (
  landlord_id uuid primary key references public.profiles(id) on delete cascade,
  ownership_status text check (ownership_status in ('owner','agent','manager','family_representative')),
  location text,
  id_document_path text,
  verification_status text not null default 'unverified' check (verification_status in ('unverified','pending','verified','rejected')),
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'info',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications(user_id, created_at desc);

-- 2. Helper functions & updated_at triggers
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and account_status = 'active'
  )
$$;

create or replace function public.notify_admins(t text, m text, ty text default 'info')
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.notifications(user_id, title, message, type)
  select id, t, m, ty
  from public.profiles
  where role = 'admin' and account_status = 'active'
$$;

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_tenant_profiles_updated on public.tenant_profiles;
create trigger trg_tenant_profiles_updated
  before update on public.tenant_profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_landlord_profiles_updated on public.landlord_profiles;
create trigger trg_landlord_profiles_updated
  before update on public.landlord_profiles
  for each row execute function public.set_updated_at();

-- 3. Auto-create profile when a user signs in with Google (or Email)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := coalesce(m->>'role', '');
  resolved_name text := coalesce(nullif(m->>'full_name',''), nullif(m->>'name',''), '');
  resolved_avatar text := coalesce(nullif(m->>'avatar_url',''), nullif(m->>'picture',''));
begin
  insert into public.profiles(id, full_name, email, phone, avatar_url, role, role_locked)
  values (
    new.id,
    resolved_name,
    coalesce(new.email, ''),
    nullif(m->>'phone',''),
    resolved_avatar,
    case when r in ('tenant','landlord') then r else 'tenant' end,
    r in ('tenant','landlord')
  )
  on conflict (id) do nothing;

  if r = 'landlord' then
    insert into public.landlord_profiles(landlord_id, ownership_status, location)
    values (new.id, nullif(m->>'ownership_status',''), nullif(m->>'location',''))
    on conflict (landlord_id) do nothing;
  else
    insert into public.tenant_profiles(tenant_id, preferred_location, preferred_type, budget_min, budget_max, bedrooms)
    values (
      new.id,
      nullif(m->>'preferred_location',''),
      nullif(m->>'preferred_type',''),
      nullif(m->>'budget_min','')::bigint,
      nullif(m->>'budget_max','')::bigint,
      nullif(m->>'bedrooms','')::int
    )
    on conflict (tenant_id) do nothing;
  end if;

  perform public.notify_admins(
    'New user registered',
    coalesce(nullif(resolved_name, ''), nullif(new.email, ''), 'A new user') || ' joined as ' || (case when r in ('tenant','landlord') then r else 'tenant' end) || '.',
    'new_user'
  );

  return new;
end
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Allow first-time Google users to lock in their role ('tenant' or 'landlord')
create or replace function public.choose_initial_role(p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.profiles;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if p_role not in ('tenant','landlord') then raise exception 'Invalid role'; end if;

  select * into p from public.profiles where id = auth.uid();
  if not found then
    insert into public.profiles(id, full_name, email, avatar_url, role, role_locked)
    select u.id,
           coalesce(nullif(u.raw_user_meta_data->>'full_name',''), nullif(u.raw_user_meta_data->>'name',''), ''),
           coalesce(u.email, ''),
           coalesce(nullif(u.raw_user_meta_data->>'avatar_url',''), nullif(u.raw_user_meta_data->>'picture','')),
           p_role,
           true
    from auth.users u
    where u.id = auth.uid()
    on conflict (id) do nothing;
  else
    if p.role_locked or p.role = 'admin' then return; end if;
    perform set_config('app.bypass_guard', 'on', true);
    update public.profiles set role = p_role, role_locked = true where id = auth.uid();
    perform set_config('app.bypass_guard', 'off', true);
  end if;

  if p_role = 'landlord' then
    insert into public.landlord_profiles(landlord_id) values (auth.uid()) on conflict do nothing;
  else
    insert into public.tenant_profiles(tenant_id) values (auth.uid()) on conflict do nothing;
  end if;
end
$$;

grant execute on function public.choose_initial_role(text) to authenticated;

-- 5. Prevent users from tampering with protected profile fields directly
create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('app.bypass_guard', true) = 'on' or auth.uid() is null then
    return new;
  end if;
  if new.id <> old.id or new.role <> old.role or new.role_locked <> old.role_locked or new.account_status <> old.account_status or new.email <> old.email then
    raise exception 'Protected profile fields cannot be changed';
  end if;
  return new;
end
$$;

drop trigger if exists trg_guard_profile on public.profiles;
create trigger trg_guard_profile
  before update on public.profiles
  for each row execute function public.guard_profile_update();

-- 6. Row Level Security & policies
alter table public.profiles enable row level security;
alter table public.tenant_profiles enable row level security;
alter table public.landlord_profiles enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "tenant_profiles_select" on public.tenant_profiles;
create policy "tenant_profiles_select" on public.tenant_profiles
  for select using (tenant_id = auth.uid() or public.is_admin());

drop policy if exists "tenant_profiles_update" on public.tenant_profiles;
create policy "tenant_profiles_update" on public.tenant_profiles
  for update using (tenant_id = auth.uid()) with check (tenant_id = auth.uid());

drop policy if exists "landlord_profiles_select" on public.landlord_profiles;
create policy "landlord_profiles_select" on public.landlord_profiles
  for select using (landlord_id = auth.uid() or public.is_admin());

drop policy if exists "landlord_profiles_update" on public.landlord_profiles;
create policy "landlord_profiles_update" on public.landlord_profiles
  for update using (landlord_id = auth.uid()) with check (landlord_id = auth.uid());

drop policy if exists "notifications_select" on public.notifications;
create policy "notifications_select" on public.notifications
  for select using (user_id = auth.uid());

drop policy if exists "notifications_update" on public.notifications;
create policy "notifications_update" on public.notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "notifications_delete" on public.notifications;
create policy "notifications_delete" on public.notifications
  for delete using (user_id = auth.uid());

revoke execute on function public.notify_admins(text, text, text) from public, anon, authenticated;

-- 7. Backfill any auth.users accounts that signed in with Google before this SQL ran
insert into public.profiles(id, full_name, email, avatar_url, role, role_locked)
select
  u.id,
  coalesce(nullif(u.raw_user_meta_data->>'full_name',''), nullif(u.raw_user_meta_data->>'name',''), ''),
  coalesce(u.email, ''),
  coalesce(nullif(u.raw_user_meta_data->>'avatar_url',''), nullif(u.raw_user_meta_data->>'picture','')),
  'tenant',
  false
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;

insert into public.tenant_profiles(tenant_id)
select p.id
from public.profiles p
left join public.tenant_profiles tp on tp.tenant_id = p.id
where p.role = 'tenant' and tp.tenant_id is null
on conflict (tenant_id) do nothing;

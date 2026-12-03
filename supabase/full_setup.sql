-- ForRent / Fie: Complete Supabase SQL Setup (Tables, Triggers, RLS, Storage, RPCs, Seed Defaults)
-- All money is stored as integer pesewas (100 pesewas = GH₵1).

create extension if not exists pgcrypto;

-- ======================= 1. TABLES & INDEXES =======================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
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

create table if not exists public.platform_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  setting_value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  landlord_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 5 and 120),
  description text not null default '' check (char_length(description) <= 4000),
  property_type text not null check (property_type in ('single_room','chamber_hall','chamber_hall_self_contained','one_bedroom','two_bedroom','three_bedroom','detached_house','semi_detached_house','storey_building','hostel','shared')),
  region text not null,
  city text not null,
  district text,
  neighbourhood text,
  address text,
  latitude numeric(9,6) check (latitude is null or latitude between -90 and 90),
  longitude numeric(9,6) check (longitude is null or longitude between -180 and 180),
  monthly_rent bigint not null check (monthly_rent > 0),
  advance_months int not null default 12 check (advance_months between 0 and 36),
  agency_fee bigint not null default 0 check (agency_fee >= 0),
  utilities_note text,
  available_from date,
  bedrooms int not null default 1 check (bedrooms between 0 and 30),
  bathrooms int not null default 1 check (bathrooms between 0 and 30),
  toilets int not null default 1 check (toilets between 0 and 30),
  kitchen text not null default 'private' check (kitchen in ('none','private','shared')),
  parking boolean not null default false,
  furnished text not null default 'unfurnished' check (furnished in ('unfurnished','semi_furnished','furnished')),
  water boolean not null default true,
  electricity boolean not null default true,
  security boolean not null default false,
  facilities text[] not null default '{}',
  availability_status text not null default 'available' check (availability_status in ('available','rented','unavailable')),
  approval_status text not null default 'not_submitted' check (approval_status in ('not_submitted','pending','approved','rejected','changes_requested')),
  listing_status text not null default 'draft' check (listing_status in ('draft','awaiting_payment','pending_approval','approved','rejected','changes_requested','published','rented','expired','removed')),
  listing_paid boolean not null default false,
  review_note text,
  landlord_verified boolean not null default false,
  is_seed boolean not null default false,
  expiry_notified boolean not null default false,
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists properties_status_city_idx on public.properties(listing_status, city);
create index if not exists properties_landlord_idx on public.properties(landlord_id);
create index if not exists properties_rent_idx on public.properties(monthly_rent);
create index if not exists properties_region_idx on public.properties(region);
create index if not exists properties_type_idx on public.properties(property_type);

create table if not exists public.property_images (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  image_url text not null,
  storage_path text,
  is_cover boolean not null default false,
  display_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists property_images_property_idx on public.property_images(property_id, display_order);
create unique index if not exists property_images_one_cover on public.property_images(property_id) where is_cover;

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  property_id uuid references public.properties(id) on delete set null,
  payment_type text not null check (payment_type in ('tenant_subscription','property_listing')),
  amount integer not null check (amount > 0),
  currency text not null default 'GHS' check (currency = 'GHS'),
  reference text not null unique,
  paystack_reference text,
  status text not null default 'pending' check (status in ('pending','successful','failed','abandoned','refunded')),
  refund_status text not null default 'none' check (refund_status in ('none','requested','processing','refunded','failed')),
  gateway_response text,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists payments_user_idx on public.payments(user_id, created_at desc);
create index if not exists payments_status_idx on public.payments(status, payment_type);

create table if not exists public.tenant_subscriptions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null,
  currency text not null default 'GHS',
  status text not null default 'active' check (status in ('active','expired')),
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  payment_id uuid not null unique references public.payments(id),
  expiry_notified boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists tenant_subscriptions_tenant_idx on public.tenant_subscriptions(tenant_id, expires_at desc);

create table if not exists public.saved_properties (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (tenant_id, property_id)
);

create table if not exists public.property_inquiries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.profiles(id) on delete cascade,
  landlord_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  tenant_name text,
  tenant_phone text,
  message text not null check (char_length(message) between 5 and 1000),
  status text not null default 'new' check (status in ('new','read','replied','closed')),
  landlord_reply text,
  replied_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists inquiries_landlord_idx on public.property_inquiries(landlord_id, created_at desc);
create index if not exists inquiries_tenant_idx on public.property_inquiries(tenant_id, created_at desc);

create table if not exists public.property_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  reason text not null check (reason in ('scam_or_fraud','wrong_information','already_rented','inappropriate_content','duplicate','other')),
  description text check (description is null or char_length(description) <= 1000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  admin_note text,
  created_at timestamptz not null default now()
);
create unique index if not exists reports_one_open on public.property_reports(reporter_id, property_id) where status in ('open','reviewing');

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

create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_created_idx on public.admin_audit_logs(created_at desc);

create table if not exists public.paystack_events (
  event_key text primary key,
  event_type text not null,
  reference text,
  status text not null default 'received',
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create table if not exists public.payment_errors (
  id uuid primary key default gen_random_uuid(),
  reference text,
  stage text not null,
  message text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.property_views (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  viewer_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists property_views_property_idx on public.property_views(property_id, created_at desc);

create table if not exists public.site_content (
  content_key text primary key,
  content jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  email text not null check (char_length(email) between 5 and 200),
  subject text check (subject is null or char_length(subject) <= 150),
  message text not null check (char_length(message) between 10 and 2000),
  status text not null default 'new' check (status in ('new','handled')),
  created_at timestamptz not null default now()
);

insert into public.platform_settings(setting_key, setting_value) values
  ('tenant_fee_pesewas', '10000'),
  ('landlord_fee_pesewas', '20000'),
  ('subscription_days', '30'),
  ('listing_days', '30'),
  ('support_email', '"support@example.com"'),
  ('support_phone', '"+233000000000"')
on conflict (setting_key) do nothing;

insert into public.site_content(content_key, content) values
  ('about', '{"body": "Fie (“home” in Twi) is a rental marketplace for Ghana. We help people find a place to live and help property owners reach the people looking for one, with transparent flat fees and secure payments."}'),
  ('faq', '[
    {"q": "How much does it cost to search for a house?", "a": "Tenants pay a flat GH₵100 for 30 days of full search access, including exact locations and landlord contact details. The current fee is always shown before you pay."},
    {"q": "How much does it cost to list a property?", "a": "Landlords pay GH₵200 per property listing. Each new property is paid separately. Listings run for 30 days unless renewed."},
    {"q": "How do I pay?", "a": "Payments are processed by Paystack with MTN Mobile Money, Telecel Cash, AirtelTigo Money (where Paystack supports it), Visa or Mastercard."},
    {"q": "Who approves listings?", "a": "Every listing is reviewed by an administrator before it becomes public."}
  ]')
on conflict (content_key) do nothing;

-- ======================= 2. FUNCTIONS & TRIGGERS =======================
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and account_status = 'active')
$$;

create or replace function public.is_landlord() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'landlord' and account_status = 'active')
$$;

create or replace function public.has_active_subscription(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.tenant_subscriptions where tenant_id = uid and status = 'active' and expires_at > now())
$$;

create or replace function public.is_property_owner(pid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.properties where id = pid and landlord_id = auth.uid())
$$;

create or replace function public.property_is_public(pid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.properties where id = pid and listing_status = 'published' and (expires_at is null or expires_at > now()))
$$;

create or replace function public.get_setting_int(k text, d int) returns int language sql stable security definer set search_path = public as $$
  select coalesce((select (setting_value #>> '{}')::int from public.platform_settings where setting_key = k), d)
$$;

create or replace function public.notify(uid uuid, t text, m text, ty text default 'info') returns void language sql security definer set search_path = public as $$
  insert into public.notifications(user_id, title, message, type) values (uid, t, m, ty)
$$;

create or replace function public.notify_admins(t text, m text, ty text default 'info') returns void language sql security definer set search_path = public as $$
  insert into public.notifications(user_id, title, message, type)
  select id, t, m, ty from public.profiles where role = 'admin' and account_status = 'active'
$$;

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

drop trigger if exists trg_properties_updated on public.properties;
create trigger trg_properties_updated before update on public.properties for each row execute function public.set_updated_at();

drop trigger if exists trg_tenant_profiles_updated on public.tenant_profiles;
create trigger trg_tenant_profiles_updated before update on public.tenant_profiles for each row execute function public.set_updated_at();

drop trigger if exists trg_landlord_profiles_updated on public.landlord_profiles;
create trigger trg_landlord_profiles_updated before update on public.landlord_profiles for each row execute function public.set_updated_at();

drop trigger if exists trg_settings_updated on public.platform_settings;
create trigger trg_settings_updated before update on public.platform_settings for each row execute function public.set_updated_at();

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); r text := coalesce(m->>'role', '');
begin
  insert into public.profiles(id, full_name, email, phone, avatar_url, role, role_locked)
  values (new.id, coalesce(nullif(m->>'full_name',''), nullif(m->>'name',''), ''), coalesce(new.email, ''), nullif(m->>'phone',''), coalesce(nullif(m->>'avatar_url',''), nullif(m->>'picture','')),
          case when r in ('tenant','landlord') then r else 'tenant' end, r in ('tenant','landlord'));
  if r = 'landlord' then
    insert into public.landlord_profiles(landlord_id, ownership_status, location)
    values (new.id, nullif(m->>'ownership_status',''), nullif(m->>'location',''));
  else
    insert into public.tenant_profiles(tenant_id, preferred_location, preferred_type, budget_min, budget_max, bedrooms)
    values (new.id, nullif(m->>'preferred_location',''), nullif(m->>'preferred_type',''),
            nullif(m->>'budget_min','')::bigint, nullif(m->>'budget_max','')::bigint, nullif(m->>'bedrooms','')::int);
  end if;
  perform public.notify_admins('New user registered', coalesce(nullif(m->>'full_name',''), new.email) || ' joined as ' || (case when r in ('tenant','landlord') then r else 'tenant' end) || '.', 'new_user');
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.choose_initial_role(p_role text) returns void language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if p_role not in ('tenant','landlord') then raise exception 'Invalid role'; end if;
  select * into p from public.profiles where id = auth.uid();
  if p.role_locked or p.role = 'admin' then return; end if;
  perform set_config('app.bypass_guard', 'on', true);
  update public.profiles set role = p_role, role_locked = true where id = auth.uid();
  perform set_config('app.bypass_guard', 'off', true);
  if p_role = 'landlord' then insert into public.landlord_profiles(landlord_id) values (auth.uid()) on conflict do nothing;
  else insert into public.tenant_profiles(tenant_id) values (auth.uid()) on conflict do nothing; end if;
end $$;

create or replace function public.guard_profile_update() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.bypass_guard', true) = 'on' or auth.uid() is null then return new; end if;
  if new.id <> old.id or new.role <> old.role or new.role_locked <> old.role_locked or new.account_status <> old.account_status or new.email <> old.email then
    raise exception 'Protected profile fields cannot be changed';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_profile on public.profiles;
create trigger trg_guard_profile before update on public.profiles for each row execute function public.guard_profile_update();

create or replace function public.guard_landlord_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.bypass_guard', true) = 'on' or auth.uid() is null then return new; end if;
  if new.verified_at is distinct from old.verified_at then raise exception 'Protected field'; end if;
  if new.verification_status <> old.verification_status then
    if not (new.verification_status = 'pending' and old.verification_status in ('unverified','rejected') and new.id_document_path is not null) then
      raise exception 'Verification status can only be changed by an administrator';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_landlord_profile on public.landlord_profiles;
create trigger trg_guard_landlord_profile before update on public.landlord_profiles for each row execute function public.guard_landlord_profile();

create or replace function public.guard_property_write() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.bypass_guard', true) = 'on' or auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    if new.landlord_id <> auth.uid() then raise exception 'Not allowed'; end if;
    if new.listing_status not in ('draft','awaiting_payment') then new.listing_status := 'draft'; end if;
    new.approval_status := 'not_submitted'; new.listing_paid := false; new.published_at := null; new.expires_at := null;
    new.review_note := null; new.is_seed := false; new.expiry_notified := false;
    new.landlord_verified := coalesce((select verification_status = 'verified' from public.landlord_profiles where landlord_id = new.landlord_id), false);
    return new;
  end if;
  if new.landlord_id <> old.landlord_id or new.approval_status <> old.approval_status or new.listing_paid <> old.listing_paid
     or new.published_at is distinct from old.published_at or new.expires_at is distinct from old.expires_at
     or new.landlord_verified <> old.landlord_verified or new.review_note is distinct from old.review_note
     or new.is_seed <> old.is_seed or new.expiry_notified <> old.expiry_notified then
    raise exception 'Protected property fields cannot be changed';
  end if;
  if new.listing_status <> old.listing_status then
    if (new.listing_status in ('draft','awaiting_payment') and old.listing_status in ('draft','awaiting_payment','expired') and not old.listing_paid) then
      null;
    elsif (new.listing_status = 'pending_approval' and old.listing_status in ('published','rejected','changes_requested') and old.listing_paid) then
      new.approval_status := 'pending';
    elsif (new.listing_status = 'rented' and old.listing_status = 'published') then
      new.availability_status := 'rented';
    elsif (new.listing_status = 'published' and old.listing_status = 'rented') then
      new.availability_status := 'available';
    else
      raise exception 'Invalid listing status change';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_property on public.properties;
create trigger trg_guard_property before insert or update on public.properties for each row execute function public.guard_property_write();

create or replace function public.sync_landlord_verified() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.verification_status is distinct from old.verification_status then
    perform set_config('app.bypass_guard', 'on', true);
    update public.properties set landlord_verified = (new.verification_status = 'verified') where landlord_id = new.landlord_id;
    perform set_config('app.bypass_guard', 'off', true);
  end if;
  return new;
end $$;

drop trigger if exists trg_sync_verified on public.landlord_profiles;
create trigger trg_sync_verified after update on public.landlord_profiles for each row execute function public.sync_landlord_verified();

create or replace function public.property_after_update() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.listing_status = 'pending_approval' and old.listing_status <> 'pending_approval' then
    perform public.notify(new.landlord_id, 'Property submitted', '"' || new.title || '" is waiting for administrator approval.', 'property_submitted');
    perform public.notify_admins('Property awaiting approval', '"' || new.title || '" needs review.', 'property_pending');
  end if;
  if new.availability_status is distinct from old.availability_status then
    insert into public.notifications(user_id, title, message, type)
    select s.tenant_id, 'Saved property updated', '"' || new.title || '" is now ' || new.availability_status || '.', 'saved_property'
    from public.saved_properties s where s.property_id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists trg_property_after_update on public.properties;
create trigger trg_property_after_update after update on public.properties for each row execute function public.property_after_update();

create or replace function public.inquiry_before_insert() returns trigger language plpgsql security definer set search_path = public as $$
declare p public.properties; pr public.profiles; n int;
begin
  select * into p from public.properties where id = new.property_id;
  select * into pr from public.profiles where id = new.tenant_id;
  select count(*) into n from public.property_inquiries where tenant_id = new.tenant_id and created_at > now() - interval '1 day';
  if n >= 15 then raise exception 'Daily inquiry limit reached. Please try again tomorrow.'; end if;
  new.landlord_id := p.landlord_id; new.tenant_name := pr.full_name; new.tenant_phone := pr.phone;
  new.status := 'new'; new.landlord_reply := null; new.replied_at := null;
  return new;
end $$;

drop trigger if exists trg_inquiry_before_insert on public.property_inquiries;
create trigger trg_inquiry_before_insert before insert on public.property_inquiries for each row execute function public.inquiry_before_insert();

create or replace function public.inquiry_after_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify(new.landlord_id, 'New tenant inquiry', coalesce(new.tenant_name, 'A tenant') || ' sent you a message.', 'inquiry');
  return new;
end $$;

drop trigger if exists trg_inquiry_after_insert on public.property_inquiries;
create trigger trg_inquiry_after_insert after insert on public.property_inquiries for each row execute function public.inquiry_after_insert();

create or replace function public.inquiry_before_update() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.bypass_guard', true) = 'on' then return new; end if;
  new.tenant_id := old.tenant_id; new.landlord_id := old.landlord_id; new.property_id := old.property_id;
  new.message := old.message; new.tenant_name := old.tenant_name; new.tenant_phone := old.tenant_phone; new.created_at := old.created_at;
  if new.landlord_reply is distinct from old.landlord_reply and new.landlord_reply is not null then
    new.replied_at := now(); new.status := 'replied';
    perform public.notify(old.tenant_id, 'A landlord replied', 'You have a new reply to your inquiry.', 'inquiry_reply');
  end if;
  return new;
end $$;

drop trigger if exists trg_inquiry_before_update on public.property_inquiries;
create trigger trg_inquiry_before_update before update on public.property_inquiries for each row execute function public.inquiry_before_update();

create or replace function public.report_after_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin perform public.notify_admins('Listing reported', 'A property was reported (' || new.reason || ').', 'report'); return new; end $$;

drop trigger if exists trg_report_after_insert on public.property_reports;
create trigger trg_report_after_insert after insert on public.property_reports for each row execute function public.report_after_insert();

create or replace function public.notification_guard() returns trigger language plpgsql as $$
begin
  new.user_id := old.user_id; new.title := old.title; new.message := old.message; new.type := old.type; new.created_at := old.created_at;
  return new;
end $$;

drop trigger if exists trg_notification_guard on public.notifications;
create trigger trg_notification_guard before update on public.notifications for each row execute function public.notification_guard();

create or replace function public.saved_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = new.tenant_id and role = 'tenant') then raise exception 'Only tenants can save properties'; end if;
  return new;
end $$;

drop trigger if exists trg_saved_guard on public.saved_properties;
create trigger trg_saved_guard before insert on public.saved_properties for each row execute function public.saved_guard();

-- ======================= 3. ROW LEVEL SECURITY =======================
alter table public.profiles enable row level security;
alter table public.tenant_profiles enable row level security;
alter table public.landlord_profiles enable row level security;
alter table public.platform_settings enable row level security;
alter table public.properties enable row level security;
alter table public.property_images enable row level security;
alter table public.payments enable row level security;
alter table public.tenant_subscriptions enable row level security;
alter table public.saved_properties enable row level security;
alter table public.property_inquiries enable row level security;
alter table public.property_reports enable row level security;
alter table public.notifications enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.paystack_events enable row level security;
alter table public.payment_errors enable row level security;
alter table public.property_views enable row level security;
alter table public.site_content enable row level security;
alter table public.contact_messages enable row level security;

drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "tenant_profiles_select" on public.tenant_profiles;
create policy "tenant_profiles_select" on public.tenant_profiles for select using (tenant_id = auth.uid() or public.is_admin());
drop policy if exists "tenant_profiles_update" on public.tenant_profiles;
create policy "tenant_profiles_update" on public.tenant_profiles for update using (tenant_id = auth.uid()) with check (tenant_id = auth.uid());

drop policy if exists "landlord_profiles_select" on public.landlord_profiles;
create policy "landlord_profiles_select" on public.landlord_profiles for select using (landlord_id = auth.uid() or public.is_admin());
drop policy if exists "landlord_profiles_update" on public.landlord_profiles;
create policy "landlord_profiles_update" on public.landlord_profiles for update using (landlord_id = auth.uid()) with check (landlord_id = auth.uid());

drop policy if exists "settings_read" on public.platform_settings;
create policy "settings_read" on public.platform_settings for select using (true);
drop policy if exists "content_read" on public.site_content;
create policy "content_read" on public.site_content for select using (true);

drop policy if exists "properties_select" on public.properties;
create policy "properties_select" on public.properties for select using (
  landlord_id = auth.uid() or public.is_admin()
  or (listing_status = 'published' and (expires_at is null or expires_at > now()) and public.has_active_subscription(auth.uid()))
);
drop policy if exists "properties_insert_landlord" on public.properties;
create policy "properties_insert_landlord" on public.properties for insert with check (landlord_id = auth.uid() and public.is_landlord());
drop policy if exists "properties_update_owner" on public.properties;
create policy "properties_update_owner" on public.properties for update using (landlord_id = auth.uid()) with check (landlord_id = auth.uid());
drop policy if exists "properties_delete_owner_draft" on public.properties;
create policy "properties_delete_owner_draft" on public.properties for delete using (landlord_id = auth.uid() and listing_status in ('draft','awaiting_payment'));

drop policy if exists "images_select" on public.property_images;
create policy "images_select" on public.property_images for select using (
  public.property_is_public(property_id) or public.is_property_owner(property_id) or public.is_admin()
);
drop policy if exists "images_insert" on public.property_images;
create policy "images_insert" on public.property_images for insert with check (public.is_property_owner(property_id));
drop policy if exists "images_update" on public.property_images;
create policy "images_update" on public.property_images for update using (public.is_property_owner(property_id)) with check (public.is_property_owner(property_id));
drop policy if exists "images_delete" on public.property_images;
create policy "images_delete" on public.property_images for delete using (public.is_property_owner(property_id));

drop policy if exists "payments_select" on public.payments;
create policy "payments_select" on public.payments for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "subs_select" on public.tenant_subscriptions;
create policy "subs_select" on public.tenant_subscriptions for select using (tenant_id = auth.uid() or public.is_admin());

drop policy if exists "saved_select" on public.saved_properties;
create policy "saved_select" on public.saved_properties for select using (tenant_id = auth.uid());
drop policy if exists "saved_insert" on public.saved_properties;
create policy "saved_insert" on public.saved_properties for insert with check (tenant_id = auth.uid());
drop policy if exists "saved_delete" on public.saved_properties;
create policy "saved_delete" on public.saved_properties for delete using (tenant_id = auth.uid());

drop policy if exists "inquiries_select" on public.property_inquiries;
create policy "inquiries_select" on public.property_inquiries for select using (tenant_id = auth.uid() or landlord_id = auth.uid() or public.is_admin());
drop policy if exists "inquiries_insert" on public.property_inquiries;
create policy "inquiries_insert" on public.property_inquiries for insert with check (
  tenant_id = auth.uid() and public.has_active_subscription(auth.uid()) and public.property_is_public(property_id)
);
drop policy if exists "inquiries_update_landlord" on public.property_inquiries;
create policy "inquiries_update_landlord" on public.property_inquiries for update using (landlord_id = auth.uid()) with check (landlord_id = auth.uid());

drop policy if exists "reports_insert" on public.property_reports;
create policy "reports_insert" on public.property_reports for insert with check (reporter_id = auth.uid());
drop policy if exists "reports_select" on public.property_reports;
create policy "reports_select" on public.property_reports for select using (reporter_id = auth.uid() or public.is_admin());

drop policy if exists "notifications_select" on public.notifications;
create policy "notifications_select" on public.notifications for select using (user_id = auth.uid());
drop policy if exists "notifications_update" on public.notifications;
create policy "notifications_update" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "notifications_delete" on public.notifications;
create policy "notifications_delete" on public.notifications for delete using (user_id = auth.uid());

drop policy if exists "audit_select_admin" on public.admin_audit_logs;
create policy "audit_select_admin" on public.admin_audit_logs for select using (public.is_admin());
drop policy if exists "events_select_admin" on public.paystack_events;
create policy "events_select_admin" on public.paystack_events for select using (public.is_admin());
drop policy if exists "payment_errors_select_admin" on public.payment_errors;
create policy "payment_errors_select_admin" on public.payment_errors for select using (public.is_admin());
drop policy if exists "views_select" on public.property_views;
create policy "views_select" on public.property_views for select using (public.is_property_owner(property_id) or public.is_admin());

drop policy if exists "contact_insert_anyone" on public.contact_messages;
create policy "contact_insert_anyone" on public.contact_messages for insert to anon, authenticated with check (status = 'new');
drop policy if exists "contact_select_admin" on public.contact_messages;
create policy "contact_select_admin" on public.contact_messages for select using (public.is_admin());
drop policy if exists "contact_update_admin" on public.contact_messages;
create policy "contact_update_admin" on public.contact_messages for update using (public.is_admin()) with check (public.is_admin());

revoke execute on function public.notify(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.notify_admins(text, text, text) from public, anon, authenticated;

-- ======================= 4. STORAGE BUCKETS & POLICIES =======================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 2097152, array['image/jpeg','image/png','image/webp']),
  ('property-images', 'property-images', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('verification-documents', 'verification-documents', false, 5242880, array['image/jpeg','image/png','application/pdf'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "avatars_read" on storage.objects;
create policy "avatars_read" on storage.objects for select using (bucket_id = 'avatars');
drop policy if exists "avatars_write" on storage.objects;
create policy "avatars_write" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars_update" on storage.objects;
create policy "avatars_update" on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "avatars_delete" on storage.objects;
create policy "avatars_delete" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "propimg_read" on storage.objects;
create policy "propimg_read" on storage.objects for select using (bucket_id = 'property-images');
drop policy if exists "propimg_write" on storage.objects;
create policy "propimg_write" on storage.objects for insert to authenticated with check (bucket_id = 'property-images' and (storage.foldername(name))[1] = auth.uid()::text and public.is_landlord());
drop policy if exists "propimg_update" on storage.objects;
create policy "propimg_update" on storage.objects for update to authenticated using (bucket_id = 'property-images' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "propimg_delete" on storage.objects;
create policy "propimg_delete" on storage.objects for delete to authenticated using (bucket_id = 'property-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "verif_owner_insert" on storage.objects;
create policy "verif_owner_insert" on storage.objects for insert to authenticated with check (bucket_id = 'verification-documents' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "verif_owner_select" on storage.objects;
create policy "verif_owner_select" on storage.objects for select to authenticated using (bucket_id = 'verification-documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
drop policy if exists "verif_owner_delete" on storage.objects;
create policy "verif_owner_delete" on storage.objects for delete to authenticated using (bucket_id = 'verification-documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- ======================= 5. RPCs & REALTIME =======================
create or replace function public.public_stats() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'properties', (select count(*) from properties where listing_status = 'published' and (expires_at is null or expires_at > now())),
    'verified_landlords', (select count(*) from landlord_profiles where verification_status = 'verified'),
    'cities', (select count(distinct city) from properties where listing_status = 'published' and (expires_at is null or expires_at > now())),
    'connections', (select count(*) from property_inquiries)
  )
$$;

create or replace function public.public_location_counts() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('city', city, 'count', c)), '[]'::jsonb)
  from (select city, count(*) c from properties where listing_status = 'published' and (expires_at is null or expires_at > now()) group by city) x
$$;

create or replace function public.get_property_previews(p_limit int default 12) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select p.id, p.title, p.property_type, p.region, p.city, p.neighbourhood, p.monthly_rent, p.bedrooms, p.bathrooms,
           p.furnished, p.availability_status, p.landlord_verified, p.is_seed,
           (select i.image_url from property_images i where i.property_id = p.id order by i.is_cover desc, i.display_order asc limit 1) as cover_url
    from properties p
    where p.listing_status = 'published' and (p.expires_at is null or p.expires_at > now())
    order by p.published_at desc nulls last
    limit least(greatest(p_limit, 1), 12)
  ) x
$$;

create or replace function public.get_property_detail(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.properties; ent boolean; res jsonb; lp public.profiles; lv text;
begin
  select * into p from public.properties where id = p_id;
  if not found then return null; end if;
  if not (p.landlord_id = auth.uid() or public.is_admin() or (p.listing_status = 'published' and (p.expires_at is null or p.expires_at > now()))) then return null; end if;
  ent := p.landlord_id = auth.uid() or public.is_admin() or public.has_active_subscription(auth.uid());
  res := to_jsonb(p) - 'expiry_notified';
  if not ent then
    res := (res - 'address') || jsonb_build_object('latitude', round(p.latitude, 2), 'longitude', round(p.longitude, 2));
  end if;
  select * into lp from public.profiles where id = p.landlord_id;
  select verification_status into lv from public.landlord_profiles where landlord_id = p.landlord_id;
  return res || jsonb_build_object(
    'entitled', ent,
    'landlord', jsonb_build_object('name', lp.full_name, 'avatar_url', lp.avatar_url, 'member_since', lp.created_at, 'verified', coalesce(lv = 'verified', false)),
    'images', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'image_url', i.image_url, 'is_cover', i.is_cover) order by i.is_cover desc, i.display_order) from public.property_images i where i.property_id = p.id), '[]'::jsonb)
  );
end $$;

create or replace function public.get_landlord_contact(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare p public.properties; lp public.profiles;
begin
  select * into p from public.properties where id = p_id;
  if not found then return null; end if;
  if not (p.landlord_id = auth.uid() or public.is_admin() or (public.has_active_subscription(auth.uid()) and p.listing_status = 'published')) then
    raise exception 'Active search access required';
  end if;
  select * into lp from public.profiles where id = p.landlord_id;
  return jsonb_build_object('name', lp.full_name, 'phone', lp.phone, 'email', lp.email);
end $$;

create or replace function public.record_property_view(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.property_is_public(p_id) then return; end if;
  if public.is_property_owner(p_id) then return; end if;
  if auth.uid() is not null and exists (select 1 from property_views where property_id = p_id and viewer_id = auth.uid() and created_at > now() - interval '1 hour') then return; end if;
  insert into property_views(property_id, viewer_id) values (p_id, auth.uid());
end $$;

create or replace function public.landlord_analytics() returns table (property_id uuid, title text, listing_status text, views bigint, saves bigint, inquiries bigint)
language sql stable security definer set search_path = public as $$
  select p.id, p.title, p.listing_status,
    (select count(*) from property_views v where v.property_id = p.id),
    (select count(*) from saved_properties s where s.property_id = p.id),
    (select count(*) from property_inquiries q where q.property_id = p.id)
  from properties p where p.landlord_id = auth.uid() order by p.created_at desc
$$;

create or replace function public.apply_payment_result(
  p_reference text, p_status text, p_paystack_ref text, p_amount int, p_currency text, p_meta_user text, p_gateway text
) returns text language plpgsql security definer set search_path = public as $$
declare pay public.payments; sub_days int; starts timestamptz; prop public.properties;
begin
  select * into pay from public.payments where reference = p_reference for update;
  if not found then
    insert into payment_errors(reference, stage, message) values (p_reference, 'apply', 'Unknown reference');
    return 'not_found';
  end if;
  if pay.status in ('successful','refunded') then return 'already_processed'; end if;

  if p_status in ('failed','abandoned') then
    update payments set status = p_status, gateway_response = p_gateway, paystack_reference = coalesce(p_paystack_ref, paystack_reference) where id = pay.id;
    perform notify(pay.user_id, 'Payment not completed', 'Your payment was not completed. You have not been charged for any service.', 'payment_failed');
    return p_status;
  end if;
  if p_status <> 'success' then return 'pending'; end if;

  if p_amount <> pay.amount or p_currency <> pay.currency or (p_meta_user is not null and p_meta_user <> pay.user_id::text) then
    insert into payment_errors(reference, stage, message, details)
      values (p_reference, 'apply', 'Amount, currency or user mismatch', jsonb_build_object('expected', pay.amount, 'got', p_amount, 'currency', p_currency, 'meta_user', p_meta_user));
    perform notify_admins('Payment processing issue', 'Reference ' || p_reference || ' did not match the expected amount/currency/user.', 'payment_issue');
    return 'mismatch';
  end if;

  perform set_config('app.bypass_guard', 'on', true);

  if pay.payment_type = 'tenant_subscription' then
    sub_days := get_setting_int('subscription_days', 30);
    select greatest(now(), coalesce(max(expires_at), now())) into starts from tenant_subscriptions where tenant_id = pay.user_id and status = 'active' and expires_at > now();
    update payments set status = 'successful', verified_at = now(), paystack_reference = p_paystack_ref, gateway_response = p_gateway where id = pay.id;
    insert into tenant_subscriptions(tenant_id, amount, currency, status, starts_at, expires_at, payment_id)
      values (pay.user_id, pay.amount, pay.currency, 'active', starts, starts + make_interval(days => sub_days), pay.id);
    perform notify(pay.user_id, 'Payment successful', 'Your GH₵' || (pay.amount / 100) || ' payment was received.', 'payment_success');
    perform notify(pay.user_id, 'Search access activated', 'You can search all listings and contact landlords for ' || sub_days || ' days.', 'subscription_active');

  elsif pay.payment_type = 'property_listing' then
    select * into prop from properties where id = pay.property_id for update;
    update payments set status = 'successful', verified_at = now(), paystack_reference = p_paystack_ref, gateway_response = p_gateway where id = pay.id;
    if not found or prop.id is null then
      insert into payment_errors(reference, stage, message) values (p_reference, 'apply', 'Property missing for listing payment');
      perform notify_admins('Payment processing issue', 'Listing payment ' || p_reference || ' has no property.', 'payment_issue');
    elsif prop.listing_paid then
      insert into payment_errors(reference, stage, message) values (p_reference, 'apply', 'Duplicate listing payment: property already paid');
      perform notify_admins('Duplicate listing payment', 'Property "' || prop.title || '" was paid twice (' || p_reference || '). Consider a refund.', 'payment_issue');
    else
      update properties set listing_paid = true, expires_at = null, approval_status = 'pending', listing_status = 'pending_approval', review_note = null where id = prop.id;
      perform notify(pay.user_id, 'Payment successful', 'Your GH₵' || (pay.amount / 100) || ' listing fee was received.', 'payment_success');
    end if;
  end if;

  perform set_config('app.bypass_guard', 'off', true);
  return 'success';
end $$;
revoke execute on function public.apply_payment_result(text, text, text, int, text, text, text) from public, anon, authenticated;

create or replace function public.expire_listings_and_subscriptions() returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  perform set_config('app.bypass_guard', 'on', true);
  for r in select id, landlord_id, title from properties where listing_status in ('published','rented') and expires_at is not null and expires_at < now() loop
    update properties set listing_status = 'expired', listing_paid = false, availability_status = 'unavailable', expiry_notified = false where id = r.id;
    perform notify(r.landlord_id, 'Listing expired', '"' || r.title || '" has expired. Renew it to publish again.', 'listing_expired');
  end loop;
  for r in select id, landlord_id, title from properties where listing_status = 'published' and expires_at between now() and now() + interval '3 days' and not expiry_notified loop
    update properties set expiry_notified = true where id = r.id;
    perform notify(r.landlord_id, 'Listing expiring soon', '"' || r.title || '" expires within 3 days.', 'listing_expiring');
  end loop;
  for r in select id, tenant_id from tenant_subscriptions where status = 'active' and expires_at between now() and now() + interval '3 days' and not expiry_notified loop
    update tenant_subscriptions set expiry_notified = true where id = r.id;
    perform notify(r.tenant_id, 'Search access expiring soon', 'Your search access ends within 3 days. Renew to keep contacting landlords.', 'subscription_expiring');
  end loop;
  update tenant_subscriptions set status = 'expired' where status = 'active' and expires_at < now();
  perform set_config('app.bypass_guard', 'off', true);
end $$;
revoke execute on function public.expire_listings_and_subscriptions() from public, anon, authenticated;

create or replace function public.log_admin(p_action text, p_type text, p_target text, p_details jsonb default '{}') returns void language sql security definer set search_path = public as $$
  insert into admin_audit_logs(admin_id, action, target_type, target_id, details) values (auth.uid(), p_action, p_type, p_target, p_details)
$$;
revoke execute on function public.log_admin(text, text, text, jsonb) from public, anon, authenticated;

create or replace function public.admin_review_property(p_id uuid, p_decision text, p_note text default null) returns void language plpgsql security definer set search_path = public as $$
declare p public.properties;
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  select * into p from properties where id = p_id for update;
  if not found then raise exception 'Property not found'; end if;
  perform set_config('app.bypass_guard', 'on', true);
  if p_decision = 'approve' then
    if not p.listing_paid then raise exception 'The listing fee has not been paid'; end if;
    update properties set approval_status = 'approved', listing_status = 'published', availability_status = 'available', review_note = null,
      published_at = coalesce(published_at, now()), expires_at = coalesce(expires_at, now() + make_interval(days => get_setting_int('listing_days', 30))) where id = p_id;
    perform notify(p.landlord_id, 'Property approved', '"' || p.title || '" is now live.', 'property_approved');
  elsif p_decision = 'reject' then
    update properties set approval_status = 'rejected', listing_status = 'rejected', review_note = p_note where id = p_id;
    perform notify(p.landlord_id, 'Property rejected', '"' || p.title || '" was rejected. ' || coalesce(p_note, ''), 'property_rejected');
  elsif p_decision = 'request_changes' then
    update properties set approval_status = 'changes_requested', listing_status = 'changes_requested', review_note = p_note where id = p_id;
    perform notify(p.landlord_id, 'Changes requested', 'Please update "' || p.title || '". ' || coalesce(p_note, ''), 'property_changes');
  elsif p_decision = 'remove' then
    update properties set listing_status = 'removed', availability_status = 'unavailable', review_note = p_note where id = p_id;
    perform notify(p.landlord_id, 'Listing removed', '"' || p.title || '" was removed by an administrator. ' || coalesce(p_note, ''), 'property_removed');
  elsif p_decision = 'mark_unavailable' then
    update properties set availability_status = 'unavailable' where id = p_id;
  else
    raise exception 'Unknown decision';
  end if;
  perform set_config('app.bypass_guard', 'off', true);
  perform log_admin('property_' || p_decision, 'property', p_id::text, jsonb_build_object('note', p_note, 'title', p.title));
end $$;

create or replace function public.admin_set_account_status(p_user uuid, p_status text) returns void language plpgsql security definer set search_path = public as $$
declare t public.profiles;
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if p_status not in ('active','suspended') then raise exception 'Invalid status'; end if;
  select * into t from profiles where id = p_user;
  if t.role = 'admin' then raise exception 'Administrator accounts cannot be suspended here'; end if;
  perform set_config('app.bypass_guard', 'on', true);
  update profiles set account_status = p_status where id = p_user;
  perform set_config('app.bypass_guard', 'off', true);
  perform log_admin('account_' || p_status, 'user', p_user::text, jsonb_build_object('email', t.email));
end $$;

create or replace function public.admin_set_landlord_verification(p_user uuid, p_status text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if p_status not in ('verified','rejected','unverified') then raise exception 'Invalid status'; end if;
  perform set_config('app.bypass_guard', 'on', true);
  update landlord_profiles set verification_status = p_status, verified_at = case when p_status = 'verified' then now() else null end where landlord_id = p_user;
  perform set_config('app.bypass_guard', 'off', true);
  perform notify(p_user, 'Verification update', 'Your landlord verification is now: ' || p_status || '.', 'verification');
  perform log_admin('landlord_' || p_status, 'user', p_user::text);
end $$;

create or replace function public.admin_resolve_report(p_id uuid, p_status text, p_note text default null) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if p_status not in ('reviewing','resolved','dismissed') then raise exception 'Invalid status'; end if;
  update property_reports set status = p_status, admin_note = p_note where id = p_id;
  perform log_admin('report_' || p_status, 'report', p_id::text, jsonb_build_object('note', p_note));
end $$;

create or replace function public.admin_broadcast(p_title text, p_message text, p_audience text) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if p_audience not in ('all','tenant','landlord') then raise exception 'Invalid audience'; end if;
  insert into notifications(user_id, title, message, type)
    select id, p_title, p_message, 'announcement' from profiles where account_status = 'active' and role <> 'admin' and (p_audience = 'all' or role = p_audience);
  get diagnostics n = row_count;
  perform log_admin('broadcast', 'notification', p_audience, jsonb_build_object('title', p_title, 'recipients', n));
  return n;
end $$;

create or replace function public.admin_update_setting(p_key text, p_value jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if p_key in ('tenant_fee_pesewas','landlord_fee_pesewas','subscription_days','listing_days') and (jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::int <= 0) then
    raise exception 'Value must be a positive number';
  end if;
  insert into platform_settings(setting_key, setting_value) values (p_key, p_value)
    on conflict (setting_key) do update set setting_value = excluded.setting_value;
  perform log_admin('setting_updated', 'setting', p_key, jsonb_build_object('value', p_value));
end $$;

create or replace function public.admin_upsert_content(p_key text, p_content jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  insert into site_content(content_key, content) values (p_key, p_content)
    on conflict (content_key) do update set content = excluded.content, updated_at = now();
  perform log_admin('content_updated', 'content', p_key);
end $$;

create or replace function public.admin_kpis() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  return jsonb_build_object(
    'total_users', (select count(*) from profiles),
    'tenants', (select count(*) from profiles where role = 'tenant'),
    'landlords', (select count(*) from profiles where role = 'landlord'),
    'properties', (select count(*) from properties),
    'published', (select count(*) from properties where listing_status = 'published'),
    'pending_approvals', (select count(*) from properties where listing_status = 'pending_approval'),
    'successful_payments', (select count(*) from payments where status = 'successful'),
    'revenue', (select coalesce(sum(amount), 0) from payments where status = 'successful'),
    'pending_reports', (select count(*) from property_reports where status in ('open','reviewing')),
    'expired', (select count(*) from properties where listing_status = 'expired')
  );
end $$;

create or replace function public.admin_analytics(p_from timestamptz, p_to timestamptz) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Forbidden'; end if;
  if p_to - p_from > interval '400 days' then raise exception 'Date range too large'; end if;
  return jsonb_build_object(
    'registrations', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date,
        'tenants', (select count(*) from profiles where role = 'tenant' and created_at::date = d::date),
        'landlords', (select count(*) from profiles where role = 'landlord' and created_at::date = d::date)) order by d), '[]'::jsonb)
      from generate_series(p_from::date::timestamp, p_to::date::timestamp, interval '1 day') d),
    'revenue', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date,
        'amount', (select coalesce(sum(amount), 0) from payments where status = 'successful' and verified_at::date = d::date)) order by d), '[]'::jsonb)
      from generate_series(p_from::date::timestamp, p_to::date::timestamp, interval '1 day') d),
    'listings', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date,
        'count', (select count(*) from properties where created_at::date = d::date)) order by d), '[]'::jsonb)
      from generate_series(p_from::date::timestamp, p_to::date::timestamp, interval '1 day') d),
    'payments_by_type', (select coalesce(jsonb_agg(jsonb_build_object('type', payment_type, 'count', c, 'amount', a)), '[]'::jsonb)
      from (select payment_type, count(*) c, coalesce(sum(amount) filter (where status = 'successful'), 0) a from payments where created_at between p_from and p_to group by 1) x),
    'payments_by_status', (select coalesce(jsonb_agg(jsonb_build_object('status', status, 'count', c)), '[]'::jsonb)
      from (select status, count(*) c from payments where created_at between p_from and p_to group by 1) x),
    'properties_by_region', (select coalesce(jsonb_agg(jsonb_build_object('region', region, 'count', c) order by c desc), '[]'::jsonb)
      from (select region, count(*) c from properties group by 1) x)
  );
end $$;

do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when others then null; end $$;

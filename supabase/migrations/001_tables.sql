-- Fie: core schema. All money is stored as integer pesewas (100 pesewas = GH₵1).
create extension if not exists pgcrypto;

create table public.profiles (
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
create index profiles_role_idx on public.profiles(role);

create table public.tenant_profiles (
  tenant_id uuid primary key references public.profiles(id) on delete cascade,
  preferred_location text,
  preferred_type text,
  budget_min bigint check (budget_min is null or budget_min >= 0),
  budget_max bigint check (budget_max is null or budget_max >= 0),
  bedrooms int check (bedrooms is null or bedrooms between 0 and 20),
  updated_at timestamptz not null default now()
);

create table public.landlord_profiles (
  landlord_id uuid primary key references public.profiles(id) on delete cascade,
  ownership_status text check (ownership_status in ('owner','agent','manager','family_representative')),
  location text,
  id_document_path text,
  verification_status text not null default 'unverified' check (verification_status in ('unverified','pending','verified','rejected')),
  verified_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.platform_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  setting_value jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.properties (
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
create index properties_status_city_idx on public.properties(listing_status, city);
create index properties_landlord_idx on public.properties(landlord_id);
create index properties_rent_idx on public.properties(monthly_rent);
create index properties_region_idx on public.properties(region);
create index properties_type_idx on public.properties(property_type);

create table public.property_images (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  image_url text not null,
  storage_path text,
  is_cover boolean not null default false,
  display_order int not null default 0,
  created_at timestamptz not null default now()
);
create index property_images_property_idx on public.property_images(property_id, display_order);
create unique index property_images_one_cover on public.property_images(property_id) where is_cover;

create table public.payments (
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
create index payments_user_idx on public.payments(user_id, created_at desc);
create index payments_status_idx on public.payments(status, payment_type);

create table public.tenant_subscriptions (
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
create index tenant_subscriptions_tenant_idx on public.tenant_subscriptions(tenant_id, expires_at desc);

create table public.saved_properties (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (tenant_id, property_id)
);

create table public.property_inquiries (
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
create index inquiries_landlord_idx on public.property_inquiries(landlord_id, created_at desc);
create index inquiries_tenant_idx on public.property_inquiries(tenant_id, created_at desc);

create table public.property_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  reason text not null check (reason in ('scam_or_fraud','wrong_information','already_rented','inappropriate_content','duplicate','other')),
  description text check (description is null or char_length(description) <= 1000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  admin_note text,
  created_at timestamptz not null default now()
);
create unique index reports_one_open on public.property_reports(reporter_id, property_id) where status in ('open','reviewing');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null default 'info',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);

create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_created_idx on public.admin_audit_logs(created_at desc);

create table public.paystack_events (
  event_key text primary key,
  event_type text not null,
  reference text,
  status text not null default 'received',
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create table public.payment_errors (
  id uuid primary key default gen_random_uuid(),
  reference text,
  stage text not null,
  message text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

create table public.property_views (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  viewer_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index property_views_property_idx on public.property_views(property_id, created_at desc);

create table public.site_content (
  content_key text primary key,
  content jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.contact_messages (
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
on conflict do nothing;

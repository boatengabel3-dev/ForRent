-- Helpers -------------------------------------------------------------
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

-- updated_at triggers ---------------------------------------------------
create trigger trg_profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger trg_properties_updated before update on public.properties for each row execute function public.set_updated_at();
create trigger trg_tenant_profiles_updated before update on public.tenant_profiles for each row execute function public.set_updated_at();
create trigger trg_landlord_profiles_updated before update on public.landlord_profiles for each row execute function public.set_updated_at();
create trigger trg_settings_updated before update on public.platform_settings for each row execute function public.set_updated_at();

-- New user -> profile ----------------------------------------------------
-- Only 'tenant' / 'landlord' can ever be requested at signup. 'admin' is impossible from the client.
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); r text := coalesce(m->>'role', '');
begin
  insert into public.profiles(id, full_name, email, phone, avatar_url, role, role_locked)
  values (new.id, coalesce(nullif(m->>'full_name',''), nullif(m->>'name',''), ''), coalesce(new.email, ''), nullif(m->>'phone',''), m->>'avatar_url',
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
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- One-time role choice for Google sign-ups (never allows admin) ---------------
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

-- Guards: stop users editing protected columns --------------------------------
create or replace function public.guard_profile_update() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if current_setting('app.bypass_guard', true) = 'on' or auth.uid() is null then return new; end if;
  if new.id <> old.id or new.role <> old.role or new.role_locked <> old.role_locked or new.account_status <> old.account_status or new.email <> old.email then
    raise exception 'Protected profile fields cannot be changed';
  end if;
  return new;
end $$;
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
create trigger trg_guard_property before insert or update on public.properties for each row execute function public.guard_property_write();

-- Keep denormalised landlord_verified in sync ------------------------------------
create or replace function public.sync_landlord_verified() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.verification_status is distinct from old.verification_status then
    perform set_config('app.bypass_guard', 'on', true);
    update public.properties set landlord_verified = (new.verification_status = 'verified') where landlord_id = new.landlord_id;
    perform set_config('app.bypass_guard', 'off', true);
  end if;
  return new;
end $$;
create trigger trg_sync_verified after update on public.landlord_profiles for each row execute function public.sync_landlord_verified();

-- Property notifications ------------------------------------------------------------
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
create trigger trg_property_after_update after update on public.properties for each row execute function public.property_after_update();

-- Inquiries -----------------------------------------------------------------------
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
create trigger trg_inquiry_before_insert before insert on public.property_inquiries for each row execute function public.inquiry_before_insert();

create or replace function public.inquiry_after_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify(new.landlord_id, 'New tenant inquiry', coalesce(new.tenant_name, 'A tenant') || ' sent you a message.', 'inquiry');
  return new;
end $$;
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
create trigger trg_inquiry_before_update before update on public.property_inquiries for each row execute function public.inquiry_before_update();

-- Reports ------------------------------------------------------------------------------
create or replace function public.report_after_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin perform public.notify_admins('Listing reported', 'A property was reported (' || new.reason || ').', 'report'); return new; end $$;
create trigger trg_report_after_insert after insert on public.property_reports for each row execute function public.report_after_insert();

-- Notifications: users may only flip is_read -----------------------------------------------
create or replace function public.notification_guard() returns trigger language plpgsql as $$
begin
  new.user_id := old.user_id; new.title := old.title; new.message := old.message; new.type := old.type; new.created_at := old.created_at;
  return new;
end $$;
create trigger trg_notification_guard before update on public.notifications for each row execute function public.notification_guard();

-- Saved properties: tenants only ----------------------------------------------------------------
create or replace function public.saved_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = new.tenant_id and role = 'tenant') then raise exception 'Only tenants can save properties'; end if;
  return new;
end $$;
create trigger trg_saved_guard before insert on public.saved_properties for each row execute function public.saved_guard();

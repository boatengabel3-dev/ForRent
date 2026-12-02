-- ======================= PUBLIC RPCs =======================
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

-- Limited public preview (max 12 newest published listings; no address, no landlord contact).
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

-- Property detail. Exact address/coordinates are only returned to entitled viewers.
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

-- Landlord phone/email: only for tenants with an active subscription (or owner/admin).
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

-- ======================= PAYMENT SETTLEMENT (service role only) =======================
-- Called by Edge Functions after they verified the transaction directly with Paystack.
-- Row-locks the payment, so concurrent webhook + callback calls settle exactly once.
create or replace function public.apply_payment_result(
  p_reference text, p_status text, p_paystack_ref text, p_amount int, p_currency text, p_meta_user text, p_gateway text
) returns text language plpgsql security definer set search_path = public as $$
declare pay public.payments; sub_days int; starts timestamptz; prop public.properties; s_id uuid;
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

-- ======================= SCHEDULED MAINTENANCE =======================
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
-- Schedule hourly (enable the pg_cron extension in Dashboard > Database > Extensions first):
-- select cron.schedule('fie-expiry', '0 * * * *', $$select public.expire_listings_and_subscriptions()$$);

-- ======================= ADMIN RPCs (each re-checks is_admin() server-side) =======================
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

-- ======================= REALTIME =======================
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when others then null; end $$;

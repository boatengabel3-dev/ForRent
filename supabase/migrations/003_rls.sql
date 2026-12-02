-- Row Level Security -------------------------------------------------------------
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

-- profiles (INSERT only happens through the auth trigger; no client INSERT/DELETE policies)
create policy "profiles_select_own_or_admin" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "profiles_update_own" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

create policy "tenant_profiles_select" on public.tenant_profiles for select using (tenant_id = auth.uid() or public.is_admin());
create policy "tenant_profiles_update" on public.tenant_profiles for update using (tenant_id = auth.uid()) with check (tenant_id = auth.uid());

create policy "landlord_profiles_select" on public.landlord_profiles for select using (landlord_id = auth.uid() or public.is_admin());
create policy "landlord_profiles_update" on public.landlord_profiles for update using (landlord_id = auth.uid()) with check (landlord_id = auth.uid());

-- settings & content: readable by everyone, writable only through admin RPCs
create policy "settings_read" on public.platform_settings for select using (true);
create policy "content_read" on public.site_content for select using (true);

-- properties: full rows only for owner, admin, or tenants with an active paid subscription
create policy "properties_select" on public.properties for select using (
  landlord_id = auth.uid() or public.is_admin()
  or (listing_status = 'published' and (expires_at is null or expires_at > now()) and public.has_active_subscription(auth.uid()))
);
create policy "properties_insert_landlord" on public.properties for insert with check (landlord_id = auth.uid() and public.is_landlord());
create policy "properties_update_owner" on public.properties for update using (landlord_id = auth.uid()) with check (landlord_id = auth.uid());
create policy "properties_delete_owner_draft" on public.properties for delete using (landlord_id = auth.uid() and listing_status in ('draft','awaiting_payment'));

create policy "images_select" on public.property_images for select using (
  public.property_is_public(property_id) or public.is_property_owner(property_id) or public.is_admin()
);
create policy "images_insert" on public.property_images for insert with check (public.is_property_owner(property_id));
create policy "images_update" on public.property_images for update using (public.is_property_owner(property_id)) with check (public.is_property_owner(property_id));
create policy "images_delete" on public.property_images for delete using (public.is_property_owner(property_id));

-- payments & subscriptions: read-only for clients. Writes only via service role / definer functions.
create policy "payments_select" on public.payments for select using (user_id = auth.uid() or public.is_admin());
create policy "subs_select" on public.tenant_subscriptions for select using (tenant_id = auth.uid() or public.is_admin());

create policy "saved_select" on public.saved_properties for select using (tenant_id = auth.uid());
create policy "saved_insert" on public.saved_properties for insert with check (tenant_id = auth.uid());
create policy "saved_delete" on public.saved_properties for delete using (tenant_id = auth.uid());

create policy "inquiries_select" on public.property_inquiries for select using (tenant_id = auth.uid() or landlord_id = auth.uid() or public.is_admin());
create policy "inquiries_insert" on public.property_inquiries for insert with check (
  tenant_id = auth.uid() and public.has_active_subscription(auth.uid()) and public.property_is_public(property_id)
);
create policy "inquiries_update_landlord" on public.property_inquiries for update using (landlord_id = auth.uid()) with check (landlord_id = auth.uid());

create policy "reports_insert" on public.property_reports for insert with check (reporter_id = auth.uid());
create policy "reports_select" on public.property_reports for select using (reporter_id = auth.uid() or public.is_admin());

create policy "notifications_select" on public.notifications for select using (user_id = auth.uid());
create policy "notifications_update" on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications_delete" on public.notifications for delete using (user_id = auth.uid());

create policy "audit_select_admin" on public.admin_audit_logs for select using (public.is_admin());
create policy "events_select_admin" on public.paystack_events for select using (public.is_admin());
create policy "payment_errors_select_admin" on public.payment_errors for select using (public.is_admin());
create policy "views_select" on public.property_views for select using (public.is_property_owner(property_id) or public.is_admin());

create policy "contact_insert_anyone" on public.contact_messages for insert to anon, authenticated with check (status = 'new');
create policy "contact_select_admin" on public.contact_messages for select using (public.is_admin());
create policy "contact_update_admin" on public.contact_messages for update using (public.is_admin()) with check (public.is_admin());

-- Lock down who can run internal functions
revoke execute on function public.notify(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.notify_admins(text, text, text) from public, anon, authenticated;

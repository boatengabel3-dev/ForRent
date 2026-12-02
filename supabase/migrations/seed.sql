-- DEVELOPMENT SEED ONLY. Run manually in the SQL editor AFTER you have registered at least one landlord account.
-- Rows are flagged is_seed = true and shown as "Sample listing" in the UI. Never run this in production.
do $$
declare l uuid;
begin
  select id into l from public.profiles where role = 'landlord' order by created_at limit 1;
  if l is null then raise notice 'Register a landlord account first, then run this seed.'; return; end if;
  perform set_config('app.bypass_guard', 'on', true);
  insert into public.properties (landlord_id, title, description, property_type, region, city, district, neighbourhood, address, latitude, longitude,
    monthly_rent, advance_months, bedrooms, bathrooms, toilets, furnished, water, electricity, security, parking, facilities,
    approval_status, listing_status, listing_paid, is_seed, published_at, expires_at) values
  (l,'Sample: Self-contained chamber and hall','Sample development listing.','chamber_hall_self_contained','Bono','Sunyani','Sunyani Municipal','Estate','Sample address',7.3349,-2.3123,45000,6,1,1,1,'unfurnished',true,true,false,false,array['Tiled floor','Pre-paid meter'],'approved','published',true,true,now(),now()+interval '30 days'),
  (l,'Sample: Two-bedroom apartment','Sample development listing.','two_bedroom','Greater Accra','Accra','Accra Metropolitan','East Legon','Sample address',5.6350,-0.1560,350000,12,2,2,2,'semi_furnished',true,true,true,true,array['Air conditioning','Parking'],'approved','published',true,true,now(),now()+interval '30 days'),
  (l,'Sample: Single room near campus','Sample development listing.','single_room','Ashanti','Kumasi','Oforikrom','Ayeduase','Sample address',6.6745,-1.5716,25000,12,1,1,1,'unfurnished',true,true,false,false,array['Near campus'],'approved','published',true,true,now(),now()+interval '30 days'),
  (l,'Sample: Three-bedroom detached house','Sample development listing.','detached_house','Western','Takoradi','Sekondi-Takoradi','Anaji','Sample address',4.9016,-1.7831,480000,12,3,3,3,'furnished',true,true,true,true,array['Garden','Borehole'],'approved','published',true,true,now(),now()+interval '30 days');
  perform set_config('app.bypass_guard', 'off', true);
end $$;

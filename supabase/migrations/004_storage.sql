-- Buckets: size + MIME restrictions enforced by Storage itself.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 2097152, array['image/jpeg','image/png','image/webp']),
  ('property-images', 'property-images', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('verification-documents', 'verification-documents', false, 5242880, array['image/jpeg','image/png','application/pdf'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Path convention: <user_id>/<...>. A user may only write inside their own folder.
create policy "avatars_read" on storage.objects for select using (bucket_id = 'avatars');
create policy "avatars_write" on storage.objects for insert to authenticated with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars_update" on storage.objects for update to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars_delete" on storage.objects for delete to authenticated using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- property-images: public read, only landlords write inside <landlord_id>/<property_id>/file
create policy "propimg_read" on storage.objects for select using (bucket_id = 'property-images');
create policy "propimg_write" on storage.objects for insert to authenticated with check (bucket_id = 'property-images' and (storage.foldername(name))[1] = auth.uid()::text and public.is_landlord());
create policy "propimg_update" on storage.objects for update to authenticated using (bucket_id = 'property-images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "propimg_delete" on storage.objects for delete to authenticated using (bucket_id = 'property-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- verification-documents: private. Owner can write/read; admins can read.
create policy "verif_owner_insert" on storage.objects for insert to authenticated with check (bucket_id = 'verification-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "verif_owner_select" on storage.objects for select to authenticated using (bucket_id = 'verification-documents' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "verif_owner_delete" on storage.objects for delete to authenticated using (bucket_id = 'verification-documents' and (storage.foldername(name))[1] = auth.uid()::text);

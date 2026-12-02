insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('soportes-permisos', 'soportes-permisos', false, 5242880,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

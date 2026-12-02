create table if not exists public.documentacion_categorias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(trim(nombre)) between 1 and 80)
);
create unique index if not exists documentacion_categorias_nombre
  on public.documentacion_categorias (lower(nombre));

create table if not exists public.documentacion_archivos (
  id uuid primary key default gen_random_uuid(),
  categoria_id uuid not null references public.documentacion_categorias(id) on delete restrict,
  titulo text not null check (char_length(trim(titulo)) between 1 and 180),
  referencia text,
  vencimiento date,
  notas text,
  archivo_path text,
  archivo_nombre text,
  creado_por uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.documentacion_destinatarios (
  id uuid primary key default gen_random_uuid(),
  razon_social text not null check (char_length(trim(razon_social)) between 1 and 180),
  rif text,
  direccion text,
  atencion_a text,
  condicion text
);

create table if not exists public.documentacion_envios (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity unique,
  fecha date not null,
  razon_social text not null,
  rif text,
  direccion text,
  atencion_a text,
  condicion text,
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 40),
  total_etiqueta text,
  entregado_por text,
  notas text,
  estado text not null default 'emitido' check (estado in ('emitido', 'recibido', 'anulado')),
  recibido_por text,
  recibido_en timestamptz,
  recibido_path text,
  recibido_nombre text,
  anulado_motivo text,
  anulado_por uuid references public.profiles(id) on delete set null,
  anulado_en timestamptz,
  creado_por uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (estado <> 'recibido' or (recibido_por is not null and recibido_en is not null)),
  check (estado <> 'anulado' or (anulado_motivo is not null and anulado_en is not null))
);

insert into public.documentacion_categorias(nombre)
values ('Legal'), ('Fiscal'), ('Operaciones'), ('Seguros'), ('Otros')
on conflict do nothing;

do $$
declare tabla text;
begin
  foreach tabla in array array['documentacion_categorias','documentacion_archivos','documentacion_destinatarios','documentacion_envios'] loop
    execute format('alter table public.%I enable row level security', tabla);
    execute format('revoke all on table public.%I from anon, authenticated', tabla);
    execute format('grant select on table public.%I to authenticated', tabla);
    execute format('grant all on table public.%I to service_role', tabla);
    execute format('drop policy if exists documentacion_lectura on public.%I', tabla);
    execute format('create policy documentacion_lectura on public.%I for select to authenticated using (public.get_my_role() in (''admin'', ''supervisor''))', tabla);
  end loop;
end;
$$;
grant usage, select on sequence public.documentacion_envios_numero_seq to service_role;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('documentacion-operativa', 'documentacion-operativa', false, 10485760,
  array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists documentacion_storage_privado on storage.objects;
create policy documentacion_storage_privado on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'documentacion-operativa')
  with check (bucket_id <> 'documentacion-operativa');

create table if not exists public.recuperacion_seguridad (
  usuario_id uuid primary key references public.profiles(id) on delete cascade,
  pregunta text not null check (pregunta in ('nacimiento','segundo_nombre','color','carro','mascota','futbol')),
  sal text not null,
  respuesta_hash text not null,
  codigo_hash text not null,
  usado_at timestamptz
);
create table if not exists public.recuperacion_intentos (
  clave text primary key,
  ventana timestamptz not null,
  total integer not null
);
alter table public.recuperacion_seguridad enable row level security;
alter table public.recuperacion_intentos enable row level security;
revoke all on public.recuperacion_seguridad, public.recuperacion_intentos from public, anon, authenticated;
grant all on public.recuperacion_seguridad, public.recuperacion_intentos to service_role;

create or replace function public.registrar_intento_recuperacion(p_clave text)
returns boolean language plpgsql set search_path = public, pg_temp as $$
declare
  v_ahora timestamptz := clock_timestamp();
  v_permitido integer;
begin
  insert into public.recuperacion_intentos(clave, ventana, total) values (p_clave, v_ahora, 1)
  on conflict (clave) do update set
    total = case when recuperacion_intentos.ventana <= v_ahora - interval '15 minutes' then 1 else recuperacion_intentos.total + 1 end,
    ventana = case when recuperacion_intentos.ventana <= v_ahora - interval '15 minutes' then v_ahora else recuperacion_intentos.ventana end
  where recuperacion_intentos.total < 5 or recuperacion_intentos.ventana <= v_ahora - interval '15 minutes'
  returning total into v_permitido;
  return v_permitido is not null;
end;
$$;
revoke all on function public.registrar_intento_recuperacion(text) from public, anon, authenticated;
grant execute on function public.registrar_intento_recuperacion(text) to service_role;

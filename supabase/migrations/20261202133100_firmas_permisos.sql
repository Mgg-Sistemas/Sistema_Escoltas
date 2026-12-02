-- Conservar el aprobador verificado por la API cuando la operación usa el rol de servicio.
create or replace function public.validar_aprobacion_permiso()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if new.estado in ('aprobado', 'rechazado') then
      new.aprobado_por := coalesce(auth.uid(), new.aprobado_por);
      new.aprobado_at := now();
    end if;
  elsif new.estado is distinct from old.estado then
    if new.estado in ('aprobado', 'rechazado') then
      new.aprobado_por := coalesce(auth.uid(), new.aprobado_por);
      new.aprobado_at := now();
    elsif new.estado = 'pendiente' then
      new.aprobado_por := null;
      new.aprobado_at := null;
      new.notas_revision := null;
    end if;
  end if;
  return new;
end;
$$;

create table if not exists public.firmas_autorizados (
  autorizacion_id uuid primary key references public.usuarios_autorizados(id) on delete cascade,
  imagen text not null check (octet_length(imagen) <= 370000),
  actualizado_por uuid references public.profiles(id) on delete set null,
  actualizado_en timestamptz not null default now()
);

create table if not exists public.firmas_permisos (
  permiso_id uuid primary key references public.permisos(id) on delete cascade,
  imagen text not null check (octet_length(imagen) <= 370000),
  aprobador_id uuid references public.profiles(id) on delete set null,
  fecha_inicio date not null,
  fecha_fin date not null
);

alter table public.firmas_autorizados enable row level security;
alter table public.firmas_permisos enable row level security;
revoke all on table public.firmas_autorizados, public.firmas_permisos from anon, authenticated;
grant all on table public.firmas_autorizados, public.firmas_permisos to service_role;

create or replace function public.capturar_firma_permiso()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' and old.estado = 'aprobado' then
    if new.estado <> old.estado or new.aprobado_por is distinct from old.aprobado_por
      or new.fecha_inicio is distinct from old.fecha_inicio or new.fecha_fin is distinct from old.fecha_fin then
      delete from public.firmas_permisos where permiso_id = new.id;
    end if;
    return new;
  end if;
  if new.estado = 'aprobado' then
    insert into public.firmas_permisos (permiso_id, imagen, aprobador_id, fecha_inicio, fecha_fin)
    select new.id, f.imagen, new.aprobado_por, new.fecha_inicio, new.fecha_fin
    from public.usuarios_autorizados a join public.firmas_autorizados f on f.autorizacion_id = a.id
    where a.usuario_id = new.aprobado_por and a.modulo = 'permisos' and a.accion = 'aprobar' and a.activo
    on conflict (permiso_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.capturar_firma_permiso() from public, anon, authenticated;
drop trigger if exists trg_capturar_firma_permiso on public.permisos;
create trigger trg_capturar_firma_permiso after insert or update of estado, aprobado_por, fecha_inicio, fecha_fin
  on public.permisos for each row execute function public.capturar_firma_permiso();

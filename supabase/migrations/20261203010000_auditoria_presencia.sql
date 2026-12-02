create table public.auditoria_presencia (
  usuario_id uuid not null references public.profiles(id) on delete cascade,
  sesion_id uuid not null,
  fecha date not null,
  ultimo_latido timestamptz not null,
  segundos integer not null default 0,
  primary key (usuario_id, sesion_id, fecha)
);

alter table public.auditoria_presencia enable row level security;
revoke all on public.auditoria_presencia from public, anon, authenticated;
grant select, insert, update on public.auditoria_presencia to service_role;
create index on public.auditoria_presencia (fecha);
create index if not exists auditoria_created_at_idx on public.auditoria (created_at);

create function public.auditoria_registrar_presencia(p_usuario uuid, p_sesion uuid)
returns void language sql set search_path = '' as $$
  insert into public.auditoria_presencia as presencia (usuario_id, sesion_id, fecha, ultimo_latido)
  values (p_usuario, p_sesion, (now() at time zone 'America/Caracas')::date, now())
  on conflict (usuario_id, sesion_id, fecha) do update
  set segundos = presencia.segundos + case
        when excluded.ultimo_latido - presencia.ultimo_latido between interval '0' and interval '90 seconds'
        then floor(extract(epoch from excluded.ultimo_latido - presencia.ultimo_latido))::integer
        else 0 end,
      ultimo_latido = greatest(presencia.ultimo_latido, excluded.ultimo_latido);
$$;

create function public.auditoria_resumen_presencia(p_desde date, p_hasta date)
returns table (usuario_id uuid, nombre text, segundos bigint, ultimo_latido timestamptz, conectado boolean)
language sql stable set search_path = '' as $$
  select p.usuario_id, u.full_name,
    coalesce(sum(p.segundos) filter (where p.fecha between p_desde and p_hasta), 0),
    max(p.ultimo_latido),
    bool_or(p.ultimo_latido >= now() - interval '3 minutes' and u.active)
  from public.auditoria_presencia p
  join public.profiles u on u.id = p.usuario_id
  where p.fecha between p_desde and p_hasta
     or (p.fecha >= (now() at time zone 'America/Caracas')::date - 1
         and p.ultimo_latido >= now() - interval '3 minutes' and u.active)
  group by p.usuario_id, u.full_name
  order by p.usuario_id;
$$;

revoke all on function public.auditoria_registrar_presencia(uuid, uuid) from public, anon, authenticated;
revoke all on function public.auditoria_resumen_presencia(date, date) from public, anon, authenticated;
grant execute on function public.auditoria_registrar_presencia(uuid, uuid) to service_role;
grant execute on function public.auditoria_resumen_presencia(date, date) to service_role;

alter table public.auditoria_presencia add column inicio_conexion timestamptz;

create or replace function public.auditoria_registrar_presencia(p_usuario uuid, p_sesion uuid)
returns void language sql set search_path = '' as $$
  with reloj as (
    select now() as instante, (now() at time zone 'America/Caracas')::date as fecha
  )
  insert into public.auditoria_presencia as presencia
    (usuario_id, sesion_id, fecha, ultimo_latido, inicio_conexion)
  select p_usuario, p_sesion, r.fecha, r.instante, coalesce(
    (select coalesce(p.inicio_conexion, p.ultimo_latido)
     from public.auditoria_presencia p
     where p.usuario_id = p_usuario and p.sesion_id = p_sesion and p.fecha = r.fecha - 1
       and p.ultimo_latido between r.instante - interval '3 minutes' and r.instante),
    r.instante)
  from reloj r
  on conflict (usuario_id, sesion_id, fecha) do update
  set segundos = presencia.segundos + case
        when excluded.ultimo_latido - presencia.ultimo_latido between interval '0' and interval '90 seconds'
        then floor(extract(epoch from excluded.ultimo_latido - presencia.ultimo_latido))::integer
        else 0 end,
      inicio_conexion = case
        when excluded.ultimo_latido > presencia.ultimo_latido + interval '3 minutes'
        then excluded.ultimo_latido
        else coalesce(presencia.inicio_conexion, presencia.ultimo_latido) end,
      ultimo_latido = greatest(presencia.ultimo_latido, excluded.ultimo_latido);
$$;

drop function public.auditoria_resumen_presencia(date, date);
create function public.auditoria_resumen_presencia(p_desde date, p_hasta date)
returns table (usuario_id uuid, nombre text, segundos bigint, ultimo_latido timestamptz,
  conectado boolean, inicio_conexion timestamptz)
language sql stable set search_path = '' as $$
  with presencia as (
    select p.*, u.full_name,
      p.ultimo_latido >= now() - interval '3 minutes' and u.active as en_linea
    from public.auditoria_presencia p
    join public.profiles u on u.id = p.usuario_id
    where p.fecha between p_desde and p_hasta
       or (p.fecha >= (now() at time zone 'America/Caracas')::date - 1
           and p.ultimo_latido >= now() - interval '3 minutes' and u.active)
  )
  select p.usuario_id, p.full_name,
    coalesce(sum(p.segundos) filter (where p.fecha between p_desde and p_hasta), 0),
    max(p.ultimo_latido), bool_or(p.en_linea),
    min(coalesce(p.inicio_conexion, p.ultimo_latido)) filter (where p.en_linea)
  from presencia p
  group by p.usuario_id, p.full_name
  order by p.usuario_id;
$$;

revoke all on function public.auditoria_resumen_presencia(date, date) from public, anon, authenticated;
grant execute on function public.auditoria_resumen_presencia(date, date) to service_role;

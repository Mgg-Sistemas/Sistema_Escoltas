create function public.auditoria_actividad_diaria(p_usuario uuid, p_desde date, p_hasta date)
returns table (fecha date, segundos bigint, sesiones bigint, ultimo_latido timestamptz)
language sql stable set search_path = '' as $$
  select p.fecha, sum(p.segundos), count(*), max(p.ultimo_latido)
  from public.auditoria_presencia p
  where p.usuario_id = p_usuario and p.fecha between p_desde and p_hasta
  group by p.fecha;
$$;

revoke all on function public.auditoria_actividad_diaria(uuid, date, date) from public, anon, authenticated;
grant execute on function public.auditoria_actividad_diaria(uuid, date, date) to service_role;

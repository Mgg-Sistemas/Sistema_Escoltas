create or replace function public.validar_fechas_permisos_personal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fin_nuevo date := coalesce(new.fecha_fin, new.fecha_inicio);
begin
  if new.estado not in ('pendiente', 'aprobado') then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('permiso:' || new.escolta_id::text, 0));
  if exists (
    select 1 from public.permisos p
    where p.escolta_id = new.escolta_id and p.id <> new.id
      and p.estado in ('pendiente', 'aprobado')
      and (
        (p.fecha_inicio <= fin_nuevo and coalesce(p.fecha_fin, p.fecha_inicio) >= new.fecha_inicio)
        or (coalesce(p.fecha_fin, p.fecha_inicio) = new.fecha_inicio - 1
          and date_trunc('month', coalesce(p.fecha_fin, p.fecha_inicio)) = date_trunc('month', new.fecha_inicio))
        or (p.fecha_inicio = fin_nuevo + 1
          and date_trunc('month', p.fecha_inicio) = date_trunc('month', fin_nuevo))
      )
  ) then
    raise exception using errcode = 'P0001',
      message = 'El integrante ya tiene un permiso solapado o consecutivo en el mismo mes.';
  end if;
  return new;
end;
$$;

revoke all on function public.validar_fechas_permisos_personal() from public, anon, authenticated;
drop trigger if exists trg_validar_fechas_permisos_personal on public.permisos;
create trigger trg_validar_fechas_permisos_personal
  before insert or update of escolta_id, fecha_inicio, fecha_fin, estado on public.permisos
  for each row execute function public.validar_fechas_permisos_personal();

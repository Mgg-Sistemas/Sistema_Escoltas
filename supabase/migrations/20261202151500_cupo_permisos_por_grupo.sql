create or replace function public.validar_cupo_permisos_por_grupo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  grupo text;
  fin_nuevo date := coalesce(new.fecha_fin, new.fecha_inicio);
begin
  if new.estado not in ('pendiente', 'aprobado') then return new; end if;
  if tg_op = 'UPDATE' and old.estado in ('pendiente', 'aprobado')
     and old.escolta_id = new.escolta_id and old.fecha_inicio = new.fecha_inicio
     and coalesce(old.fecha_fin, old.fecha_inicio) = fin_nuevo then return new; end if;

  -- Mantiene el mismo orden de bloqueo para lotes que tocan varios grupos.
  perform pg_advisory_xact_lock(hashtextextended('permisos:cupo-por-grupo', 0));
  select coalesce(substring(e.notas from '\[CAT:([^]]+)\]'),
    case when e.codigo like 'SEG%' then 'seguridad'
         when e.codigo like 'CHO%' then 'chofer' else 'escolta' end)
  into grupo
  from public.escoltas e where e.id = new.escolta_id;

  if exists (
    with ocupados as (
      select p.escolta_id, p.fecha_inicio, coalesce(p.fecha_fin, p.fecha_inicio) as fin
      from public.permisos p join public.escoltas e on e.id = p.escolta_id
      where p.estado in ('pendiente', 'aprobado') and p.id <> new.id
        and p.escolta_id <> new.escolta_id
        and p.fecha_inicio <= fin_nuevo and coalesce(p.fecha_fin, p.fecha_inicio) >= new.fecha_inicio
        and coalesce(substring(e.notas from '\[CAT:([^]]+)\]'),
          case when e.codigo like 'SEG%' then 'seguridad'
               when e.codigo like 'CHO%' then 'chofer' else 'escolta' end) = grupo
    ), dias as (
      select new.fecha_inicio as dia
      union select fecha_inicio from ocupados where fecha_inicio > new.fecha_inicio
    )
    select 1 from dias join ocupados on ocupados.fecha_inicio <= dias.dia and ocupados.fin >= dias.dia
    group by dias.dia having count(distinct ocupados.escolta_id) >= 4
  ) then
    raise exception using errcode = 'P0001',
      message = 'El grupo ya tiene cuatro integrantes con permiso en al menos uno de los días seleccionados.';
  end if;
  return new;
end;
$$;

revoke all on function public.validar_cupo_permisos_por_grupo() from public, anon, authenticated;
drop trigger if exists trg_validar_cupo_permisos_por_grupo on public.permisos;
create trigger trg_validar_cupo_permisos_por_grupo
  before insert or update of escolta_id, fecha_inicio, fecha_fin, estado on public.permisos
  for each row execute function public.validar_cupo_permisos_por_grupo();

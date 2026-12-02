-- El folio de presentación no constituye una modificación operativa del permiso.
do $$
begin
  if not exists (
    select 1 from pg_trigger where tgrelid = 'public.permisos'::regclass and tgname = 'trg_updated_at'
  ) then return; end if;

  alter table public.permisos disable trigger trg_updated_at;
  update public.permisos p
  set updated_at = (a.cambios #>> '{old,updated_at}')::timestamptz
  from public.auditoria a
  where a.tabla = 'permisos' and a.operacion = 'UPDATE' and a.registro_id = p.id
    and a.cambios #>> '{old,folio}' is null
    and a.cambios #>> '{new,folio}' = p.folio::text
    and a.cambios #>> '{old,updated_at}' is not null
    and p.updated_at = (a.cambios #>> '{new,updated_at}')::timestamptz
    and (a.cambios->'old') - 'folio' - 'updated_at' = (a.cambios->'new') - 'folio' - 'updated_at';
  alter table public.permisos enable trigger trg_updated_at;
end;
$$;

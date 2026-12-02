create or replace function public.crear_periodo_nomina_con_personal(
  p_nombre text, p_inicio date, p_fin date, p_actor uuid, p_integrantes jsonb
)
returns public.periodos_nomina
language plpgsql
set search_path = ''
as $$
declare
  periodo public.periodos_nomina;
begin
  if p_integrantes is null or jsonb_typeof(p_integrantes) <> 'array'
     or jsonb_array_length(p_integrantes) = 0 then
    raise exception 'Selecciona al menos un integrante para crear la nómina.' using errcode = '23514';
  end if;

  perform pg_advisory_xact_lock(hashtext('escoltas.periodo_nomina_abierto'));
  if exists (select 1 from public.periodos_nomina where fecha_inicio <= p_fin and fecha_fin >= p_inicio) then
    raise exception 'El rango coincide con un período existente.' using errcode = '23514';
  end if;

  insert into public.periodos_nomina (nombre, fecha_inicio, fecha_fin, creado_por)
  values (p_nombre, p_inicio, p_fin, p_actor)
  returning * into periodo;

  insert into public.nomina_detalles (periodo_id, escolta_id, sueldo_base, dias_trabajados)
  select periodo.id, integrante.escolta_id, integrante.sueldo_base, integrante.dias_trabajados
  from jsonb_to_recordset(p_integrantes) as integrante(escolta_id uuid, sueldo_base numeric, dias_trabajados numeric);

  return periodo;
end;
$$;

revoke all on function public.crear_periodo_nomina_con_personal(text, date, date, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.crear_periodo_nomina_con_personal(text, date, date, uuid, jsonb) to service_role;

create or replace function public.exigir_personal_nuevo_periodo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.periodos_nomina where id = new.id)
     and not exists (select 1 from public.nomina_detalles where periodo_id = new.id) then
    raise exception 'Selecciona al menos un integrante para crear la nómina.' using errcode = '23514';
  end if;
  return null;
end;
$$;

revoke all on function public.exigir_personal_nuevo_periodo() from public, anon, authenticated;
drop trigger if exists trg_exigir_personal_nuevo_periodo on public.periodos_nomina;
create constraint trigger trg_exigir_personal_nuevo_periodo
  after insert on public.periodos_nomina deferrable initially deferred
  for each row execute function public.exigir_personal_nuevo_periodo();

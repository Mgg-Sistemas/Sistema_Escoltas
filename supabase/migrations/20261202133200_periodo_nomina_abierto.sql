create or replace function public.validar_periodo_nomina_abierto()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.estado <> 'abierto' then return new; end if;
  if tg_op = 'UPDATE' and old.estado = 'abierto' then return new; end if;
  perform pg_advisory_xact_lock(hashtext('escoltas.periodo_nomina_abierto'));
  if exists (select 1 from public.periodos_nomina where estado = 'abierto' and id <> new.id) then
    raise exception using errcode = '23514', message = 'Cierra la nómina abierta antes de abrir otro período.';
  end if;
  return new;
end;
$$;
revoke all on function public.validar_periodo_nomina_abierto() from public, anon, authenticated;
drop trigger if exists trg_validar_periodo_nomina_abierto on public.periodos_nomina;
create trigger trg_validar_periodo_nomina_abierto
  before insert or update of estado on public.periodos_nomina
  for each row execute function public.validar_periodo_nomina_abierto();

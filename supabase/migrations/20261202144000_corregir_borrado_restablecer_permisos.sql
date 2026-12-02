create or replace function public.restablecer_permisos_y_folios()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  eliminados bigint;
begin
  lock table public.permisos in access exclusive mode;
  -- El guardián de Supabase exige una condición explícita para el borrado.
  delete from public.permisos where id is not null;
  get diagnostics eliminados = row_count;
  alter sequence public.permisos_folio_seq restart with 1;
  return eliminados;
end;
$$;

revoke all on function public.restablecer_permisos_y_folios() from public, anon, authenticated;
grant execute on function public.restablecer_permisos_y_folios() to service_role;

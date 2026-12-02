create sequence if not exists public.permisos_folio_seq;
alter table public.permisos add column if not exists folio bigint;
alter sequence public.permisos_folio_seq owned by public.permisos.folio;
alter table public.permisos alter column folio set default nextval('public.permisos_folio_seq');
update public.permisos set folio = nextval('public.permisos_folio_seq') where folio is null;
alter table public.permisos alter column folio set not null;
create unique index if not exists permisos_folio_uq on public.permisos(folio);
grant usage on sequence public.permisos_folio_seq to authenticated, service_role;

create or replace function public.proteger_folio_permiso()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.folio is distinct from old.folio then
    raise exception 'El folio del permiso no se puede modificar.';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_proteger_folio_permiso on public.permisos;
create trigger trg_proteger_folio_permiso before update of folio on public.permisos
  for each row execute function public.proteger_folio_permiso();

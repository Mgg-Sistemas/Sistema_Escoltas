update public.tipos_permiso set activo = false
where activo and nombre not in ('Extraordinario', 'Especial', 'Navideño');

insert into public.tipos_permiso (nombre, descripcion, requiere_comprobante, activo) values
  ('Extraordinario', 'Permiso extraordinario.', false, true),
  ('Especial', 'Permiso especial.', false, true),
  ('Navideño', 'Permiso navideño.', false, true)
on conflict (nombre) do update set activo = true, requiere_comprobante = false;

alter table public.tipos_permiso add constraint catalogo_activo_permisos
  check (not activo or (nombre in ('Extraordinario', 'Especial', 'Navideño') and not requiere_comprobante));

create function public.validar_tipo_permiso_nuevo()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.tipo_id is not distinct from old.tipo_id then return new; end if;
  if not exists (select from public.tipos_permiso where id = new.tipo_id and activo) then
    raise exception using errcode = '23514', message = 'Selecciona un tipo de permiso vigente.';
  end if;
  return new;
end;
$$;

create trigger validar_tipo_permiso_nuevo before insert or update of tipo_id on public.permisos
for each row execute function public.validar_tipo_permiso_nuevo();
revoke all on function public.validar_tipo_permiso_nuevo() from public, anon, authenticated;

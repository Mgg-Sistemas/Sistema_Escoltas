create function public.guardar_matriz_rol(p_rol uuid, p_clave text, p_permisos jsonb,
  p_vistas jsonb, p_solo_telefono boolean, p_actor uuid)
returns void language plpgsql set search_path = '' as $$
begin
  perform 1 from public.roles where id = p_rol and nombre = p_clave and activo for update;
  if not found then raise exception 'El rol no existe o está desactivado.'; end if;

  insert into public.roles_permisos (role, permisos, vistas_telefono, solo_telefono, updated_by)
  values (p_clave, p_permisos, p_vistas, p_solo_telefono, p_actor)
  on conflict (role) do update set permisos = excluded.permisos,
    vistas_telefono = excluded.vistas_telefono, solo_telefono = excluded.solo_telefono,
    updated_by = excluded.updated_by, updated_at = now();

  delete from public.rol_permisos where rol_id = p_rol and concedido;
  insert into public.rol_permisos (rol_id, permiso_id, concedido)
  select p_rol, c.id, true from public.permisos_sistema c
  join jsonb_each(p_permisos) m on m.key = c.modulo
  where c.activo and (m.value->'full' = 'true'::jsonb
    or (c.codigo like '%.ver' and m.value->'lectura' = 'true'::jsonb)
    or (c.codigo not like '%.ver' and m.value->'escritura' = 'true'::jsonb))
  on conflict (rol_id, permiso_id) do update set concedido = excluded.concedido;
end;
$$;

revoke all on function public.guardar_matriz_rol(uuid,text,jsonb,jsonb,boolean,uuid) from public, anon, authenticated;
grant execute on function public.guardar_matriz_rol(uuid,text,jsonb,jsonb,boolean,uuid) to service_role;

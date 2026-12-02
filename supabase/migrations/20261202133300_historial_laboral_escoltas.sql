alter table public.escoltas add column if not exists sueldo_base numeric(12,2);

create table if not exists public.historial_laboral_escoltas (
  id uuid primary key default gen_random_uuid(),
  escolta_id uuid not null references public.escoltas(id) on delete cascade,
  tipo text not null check (tipo in ('sueldo', 'cargo')),
  anterior text,
  nuevo text,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists historial_laboral_escolta_fecha
  on public.historial_laboral_escoltas(escolta_id, created_at desc);
alter table public.historial_laboral_escoltas enable row level security;
revoke all on table public.historial_laboral_escoltas from anon, authenticated;
grant select on table public.historial_laboral_escoltas to authenticated;
grant all on table public.historial_laboral_escoltas to service_role;
drop policy if exists historial_laboral_lectura on public.historial_laboral_escoltas;
create policy historial_laboral_lectura on public.historial_laboral_escoltas for select to authenticated
  using (public.get_my_role() in ('admin', 'supervisor', 'contador'));

create or replace function public.registrar_historial_laboral_escolta()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  sueldo_anterior numeric;
  cargo_anterior text;
  cargo_nuevo text := trim(substring(new.notas from '\[CARGO:([^]]+)\]'));
begin
  if tg_op = 'UPDATE' then
    sueldo_anterior := old.sueldo_base;
    cargo_anterior := trim(substring(old.notas from '\[CARGO:([^]]+)\]'));
  end if;
  if sueldo_anterior is distinct from new.sueldo_base then
    insert into public.historial_laboral_escoltas(escolta_id, tipo, anterior, nuevo, actor_id)
    values (new.id, 'sueldo', sueldo_anterior::text, new.sueldo_base::text, auth.uid());
  end if;
  if cargo_anterior is distinct from cargo_nuevo then
    insert into public.historial_laboral_escoltas(escolta_id, tipo, anterior, nuevo, actor_id)
    values (new.id, 'cargo', cargo_anterior, cargo_nuevo, auth.uid());
  end if;
  return new;
end;
$$;
revoke all on function public.registrar_historial_laboral_escolta() from public, anon, authenticated;
drop trigger if exists trg_historial_laboral_escolta on public.escoltas;
create trigger trg_historial_laboral_escolta after insert or update of sueldo_base, notas
  on public.escoltas for each row execute function public.registrar_historial_laboral_escolta();

-- Recuperar el último sueldo base positivo para las fichas sin un sueldo registrado.
with ultimo as (
  select distinct on (d.escolta_id) d.escolta_id, d.sueldo_base
  from public.nomina_detalles d join public.periodos_nomina p on p.id = d.periodo_id
  where d.sueldo_base > 0
  order by d.escolta_id, p.fecha_fin desc, d.created_at desc, d.id desc
)
update public.escoltas e set sueldo_base = u.sueldo_base from ultimo u
where e.id = u.escolta_id and (e.sueldo_base is null or e.sueldo_base = 0);

create or replace function public.inicializar_sueldo_nomina()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.sueldo_base > 0 then
    update public.escoltas set sueldo_base = new.sueldo_base
    where id = new.escolta_id and (sueldo_base is null or sueldo_base = 0);
  end if;
  return new;
end;
$$;
revoke all on function public.inicializar_sueldo_nomina() from public, anon, authenticated;
drop trigger if exists trg_inicializar_sueldo_nomina on public.nomina_detalles;
create trigger trg_inicializar_sueldo_nomina after insert
  on public.nomina_detalles for each row execute function public.inicializar_sueldo_nomina();

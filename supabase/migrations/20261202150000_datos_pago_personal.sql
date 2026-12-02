create table if not exists public.datos_pago_personal (
  id uuid primary key default gen_random_uuid(),
  escolta_id uuid not null references public.escoltas(id) on delete cascade,
  tipo text not null check (tipo in ('pago_movil', 'transferencia', 'binance', 'trc20')),
  datos jsonb not null check (jsonb_typeof(datos) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists datos_pago_personal_escolta_idx on public.datos_pago_personal(escolta_id);
alter table public.datos_pago_personal enable row level security;
revoke all on public.datos_pago_personal from public, anon, authenticated;
grant select, insert, update, delete on public.datos_pago_personal to service_role;

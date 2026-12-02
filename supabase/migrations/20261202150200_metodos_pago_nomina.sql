alter table public.pagos drop constraint if exists pagos_metodo_check;
alter table public.pagos add constraint pagos_metodo_check
  check (metodo in ('transferencia', 'efectivo', 'cheque', 'pago_movil', 'zelle', 'binance', 'trc20'));

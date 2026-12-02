/* ============================================================
   SISTEMA ESCOLTAS · Metadatos de Pagos (USD / Bs, método y tasa)
   Permite registrar pagos en USD ($) o Bolívares (Bs) sin romper
   el esquema existente de la tabla `pagos`.
   ============================================================ */

const PREFIJO_META = 'meta:';

export const METODOS_PAGO_COMPLETOS = [
  { value: 'transferencia', label: 'Transferencia bancaria' },
  { value: 'pago_movil', label: 'Pago móvil' },
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'zelle', label: 'Zelle' },
  { value: 'binance', label: 'Binance / USDT' },
  { value: 'trc20', label: 'Billetera TRC20 / USDT' },
  { value: 'cheque', label: 'Cheque' },
];

export const MONEDAS_PAGO = [
  { value: 'USD', label: 'Dólares ($ USD)' },
  { value: 'BS', label: 'Bolívares (Bs)' },
];

export function etiquetaMetodoPago(metodo) {
  const m = String(metodo || '').toLowerCase();
  const encontrado = METODOS_PAGO_COMPLETOS.find((item) => item.value === m);
  if (encontrado) return encontrado.label;
  return m ? m.charAt(0).toUpperCase() + m.slice(1).replaceAll('_', ' ') : 'Transferencia';
}

export function codificarMetaPago({ moneda = 'USD', montoOriginal, montoBs, tasa }) {
  const mon = String(moneda || 'USD').toUpperCase() === 'BS' ? 'BS' : 'USD';
  const payload = { m: mon };
  if (Number(montoOriginal) > 0) payload.mo = Math.round(Number(montoOriginal) * 100) / 100;
  if (Number(montoBs) > 0) payload.bs = Math.round(Number(montoBs) * 100) / 100;
  if (Number(tasa) > 0) payload.t = Math.round(Number(tasa) * 10000) / 10000;
  return PREFIJO_META + JSON.stringify(payload);
}

export function decodificarMetaPago(pago) {
  const raw = String(pago?.comprobante_url || '');
  let meta = null;
  if (raw.startsWith(PREFIJO_META)) {
    try {
      meta = JSON.parse(raw.slice(PREFIJO_META.length));
    } catch {
      meta = null;
    }
  }
  const moneda = String(meta?.m || 'USD').toUpperCase() === 'BS' ? 'BS' : 'USD';
  const montoUsd = Math.round((Number(pago?.monto) || 0) * 100) / 100;
  const tasa = Number(meta?.t) > 0 ? Number(meta.t) : null;
  const montoBs = Number(meta?.bs) > 0
    ? Math.round(Number(meta.bs) * 100) / 100
    : moneda === 'BS' && Number(meta?.mo) > 0
      ? Math.round(Number(meta.mo) * 100) / 100
      : null;
  const montoNativo = moneda === 'BS' ? (montoBs ?? montoUsd) : montoUsd;
  const metodoLabel = etiquetaMetodoPago(pago?.metodo);
  const tipoLabel = moneda === 'BS' ? `${metodoLabel} · Bs` : `${metodoLabel} · $ USD`;

  return {
    moneda,
    montoUsd,
    montoBs,
    montoNativo,
    tasa,
    metodoLabel,
    tipoLabel,
  };
}

export function fmtUsdPago(n) {
  return '$ ' + (Number(n) || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtBsPago(n) {
  return 'Bs ' + (Number(n) || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

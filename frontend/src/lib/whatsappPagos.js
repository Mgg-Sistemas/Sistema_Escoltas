/* ============================================================
   SISTEMA ESCOLTAS · Mensajes de WhatsApp con Emojis (Estilo GT)
   ============================================================ */
import { decodificarMetaPago, fmtBsPago, fmtUsdPago } from './pagoMeta.js';
import { estadoLabel } from './constants.js';

function fechaCorta(iso) {
  const [a, m, d] = String(iso || '').slice(0, 10).split('-');
  return d && m && a ? `${d}/${m}/${a}` : String(iso || '—').slice(0, 10);
}

function emojiMetodo(metodo = '', moneda = 'USD') {
  const m = String(metodo).toLowerCase();
  if (m.includes('movil') || m.includes('móvil')) return '📱';
  if (m.includes('transferencia')) return '🏦';
  if (m.includes('zelle')) return '⚡';
  if (m.includes('binance')) return '🪙';
  if (m.includes('cheque')) return '🧾';
  if (moneda === 'BS') return '🇻🇪';
  return '💵';
}

function emojiEstado(estado = '') {
  const e = String(estado).toLowerCase();
  if (e === 'confirmado' || e === 'pagado') return '✅';
  if (e === 'anulado') return '❌';
  return '📝';
}

export function mensajeHistorialPagosWhatsApp({ pagos = [], trabajador = null, periodosPorId = {}, escoltasPorId = {} }) {
  const ordenados = [...pagos].sort((a, b) => String(b.fecha_pago || '').localeCompare(String(a.fecha_pago || '')));
  const nombreTrab = trabajador
    ? [trabajador.nombres, trabajador.apellidos].filter(Boolean).join(' ').trim()
    : null;

  const L = [];
  if (nombreTrab) {
    L.push(`💵 *Historial de Pagos — ${nombreTrab}*`);
    const ficha = [trabajador?.codigo, trabajador?.cedula ? `C.I. ${trabajador.cedula}` : ''].filter(Boolean).join(' · ');
    if (ficha) L.push(`🪪 _${ficha}_`);
  } else {
    L.push('💵 *Historial de Pagos de Nómina*');
  }
  L.push('_ESCOLTAS · Seguridad y Vigilancia_');
  L.push(`📅 *Emitido:* ${fechaCorta(new Date().toISOString())}`);
  L.push('');

  if (!ordenados.length) {
    L.push('Sin pagos registrados en este filtro. ⏳');
    return L.join('\n');
  }

  let totalUsdEq = 0;
  let totalSoloUsd = 0;
  let totalSoloBs = 0;

  ordenados.slice(0, 35).forEach((p, idx) => {
    const meta = decodificarMetaPago(p);
    if (p.estado !== 'anulado') {
      totalUsdEq += meta.montoUsd;
      if (meta.moneda === 'BS') totalSoloBs += meta.montoBs ?? 0;
      else totalSoloUsd += meta.montoUsd;
    }
    const per = periodosPorId[p.periodo_id];
    const esc = escoltasPorId[p.escolta_id];
    const montoStr = meta.moneda === 'BS' && meta.montoBs
      ? `${fmtBsPago(meta.montoBs)} (eq. ${fmtUsdPago(meta.montoUsd)})`
      : fmtUsdPago(meta.montoUsd);
    const personaPrefix = !nombreTrab && esc ? `${esc.nombres} ${esc.apellidos} · ` : '';

    L.push(`${idx + 1}. ${emojiEstado(p.estado)} ${personaPrefix}*${montoStr}*`);
    L.push(`   📅 ${fechaCorta(p.fecha_pago)} · ${emojiMetodo(p.metodo, meta.moneda)} ${meta.tipoLabel}${p.referencia ? ` · Ref: ${p.referencia}` : ''}`);
    if (per?.nombre) L.push(`   📌 _${per.nombre}_`);
  });

  if (ordenados.length > 35) {
    L.push(`_… y ${ordenados.length - 35} pago(s) más en el PDF completo._`);
  }

  L.push('');
  L.push('💰 *Resumen Total:*');
  if (totalSoloUsd > 0) L.push(`💵 *Pagado en Dólares ($):* ${fmtUsdPago(totalSoloUsd)}`);
  if (totalSoloBs > 0) L.push(`🇻🇪 *Pagado en Bolívares (Bs):* ${fmtBsPago(totalSoloBs)}`);
  L.push(`📊 *Total Equivalente USD:* ${fmtUsdPago(totalUsdEq)} (${ordenados.length} pago${ordenados.length === 1 ? '' : 's'})`);

  if (ordenados.length === 1) {
    const unico = ordenados[0];
    L.push(`🔹 *Estado:* ${estadoLabel(unico.estado || 'registrado')}`);
  }

  return L.join('\n');
}

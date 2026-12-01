/* ============================================================
   SISTEMA ESCOLTAS · Mensajes de WhatsApp con Emojis (Estilo GT)
   ============================================================ */
import { decodificarMetaPago, fmtBsPago, fmtUsdPago } from './pagoMeta.js';
import { estadoLabel } from './constants.js';

const HOY_CARACAS = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' });
const SEP = '━━━━━━━━━━━━━━━━━━━━';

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

export function normalizarTelefonoWhatsApp(telefono = '') {
  let digitos = String(telefono || '').replace(/\D/g, '');
  if (!digitos) return '';
  if (digitos.startsWith('00')) digitos = digitos.slice(2);
  if (digitos.length === 11 && digitos.startsWith('0')) {
    return '58' + digitos.slice(1);
  }
  if (digitos.length === 10 && digitos.startsWith('4')) {
    return '58' + digitos;
  }
  return digitos;
}

export function mensajeHistorialPagosWhatsApp({ pagos = [], trabajador = null, periodosPorId = {}, escoltasPorId = {} }) {
  const ordenados = [...pagos].sort((a, b) => String(b.fecha_pago || '').localeCompare(String(a.fecha_pago || '')));
  const nombreTrab = trabajador
    ? [trabajador.nombres, trabajador.apellidos].filter(Boolean).join(' ').trim()
    : null;

  const L = [
    '*SISTEMA DE ESCOLTAS*',
    '🛡️ _Seguridad y Vigilancia_',
    SEP,
  ];

  if (nombreTrab) {
    L.push('💵 *HISTORIAL DE PAGOS*');
    L.push(`👤 *Trabajador:* ${nombreTrab}`);
    const ficha = [trabajador?.codigo, trabajador?.cedula ? `C.I. ${trabajador.cedula}` : ''].filter(Boolean).join(' · ');
    if (ficha) L.push(`🪪 *Ficha:* ${ficha}`);
  } else {
    L.push('💵 *HISTORIAL DE PAGOS DE NÓMINA*');
  }
  L.push(`📅 *Emitido:* ${fechaCorta(HOY_CARACAS.format(new Date()))}`);
  L.push('');

  if (!ordenados.length) {
    L.push('⏳ _Sin pagos registrados en este filtro._');
    return L.join('\n');
  }

  L.push('📋 *DETALLE DE PAGOS*');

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
    const personaTitulo = !nombreTrab && esc
      ? ` — ${[esc.nombres, esc.apellidos].filter(Boolean).join(' ')}`
      : '';

    L.push(`*${idx + 1}.* ${emojiEstado(p.estado)} *${montoStr}*${personaTitulo}`);
    L.push(`• 📅 *Fecha:* ${fechaCorta(p.fecha_pago)}`);
    L.push(`• ${emojiMetodo(p.metodo, meta.moneda)} *Tipo:* ${meta.tipoLabel}${p.referencia ? ` · *Ref:* ${p.referencia}` : ''}`);
    if (per?.nombre) L.push(`• 📌 *Período:* ${per.nombre}`);
    L.push(`• 🔹 *Estado:* ${estadoLabel(p.estado || 'registrado')}`);
    if (idx < Math.min(ordenados.length, 35) - 1) L.push('');
  });

  if (ordenados.length > 35) {
    L.push('');
    L.push(`📄 _… y ${ordenados.length - 35} pago(s) más en el PDF completo._`);
  }

  L.push('');
  L.push(SEP);
  L.push('💰 *RESUMEN DE PAGOS*');
  if (totalSoloUsd > 0) L.push(`• 💵 *Pagado en USD ($):* ${fmtUsdPago(totalSoloUsd)}`);
  if (totalSoloBs > 0) L.push(`• 🇻🇪 *Pagado en Bolívares (Bs):* ${fmtBsPago(totalSoloBs)}`);
  L.push(`• 📊 *Total Equivalente USD:* ${fmtUsdPago(totalUsdEq)} (${ordenados.length} pago${ordenados.length === 1 ? '' : 's'})`);

  return L.join('\n');
}

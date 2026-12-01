const EMOJIS = {
  activos: '✅', activo: '✅', asistencias: '🕒', aprobado: '✅', aprobada: '✅',
  pagado: '💵', pagada: '💵', pendientes: '⏳', pendiente: '⏳', registrado: '📝',
  presente: '✅', ausente: '❌', tarde: '🕒', justificada: '📌',
  'total neto': '💰', 'horas registradas': '🕒',
  inactivo: '⚪', cancelada: '❌', rechazado: '❌', anulado: '❌',
};

const SEP = '━━━━━━━━━━━━━━━━━━━━';
const clave = (texto) => String(texto ?? '').trim().toLocaleLowerCase('es');
const icono = (valor) => (Object.hasOwn(EMOJIS, valor) ? EMOJIS[valor] : '🔹');
const limpio = (texto) => String(texto ?? '').replace(/[\r\n*_~`]+/g, ' ').trim();
const fechaCorta = new Intl.DateTimeFormat('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });

function formatearFechaCorta(valor) {
  const iso = String(valor ?? '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso) && Number.isFinite(Date.parse(iso))) {
    return fechaCorta.format(new Date(iso + 'T00:00:00Z'));
  }
  return limpio(valor);
}

export function mensajeReporteWhatsApp({ titulo, columnas, filas, indicadores, fecha }) {
  const resumen = [
    '*SISTEMA DE ESCOLTAS*',
    '🛡️ _Seguridad y Vigilancia_',
    SEP,
    `📋 *REPORTE DE ${limpio(titulo).toUpperCase()}*`,
    `📅 *Emitido:* ${formatearFechaCorta(fecha)}`,
  ];

  const indicesFecha = columnas.flatMap((c, i) => (['fecha', 'inicio', 'fin'].includes(clave(c)) ? [i] : []));
  const fechas = filas.flatMap((fila) => indicesFecha.map((i) => String(fila[i] ?? '').slice(0, 10)))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d))).sort();
  if (fechas.length) {
    const desde = formatearFechaCorta(fechas[0]);
    const hasta = formatearFechaCorta(fechas.at(-1));
    resumen.push(`🗓️ *Período:* ${desde === hasta ? desde : `${desde} al ${hasta}`}`);
  }
  resumen.push(`📊 *Registros:* ${filas.length}`);

  const indicadoresValidos = (indicadores || []).filter(([, valor]) => valor != null && String(valor).trim() !== '');
  if (indicadoresValidos.length) {
    resumen.push('', '📈 *INDICADORES*');
    for (const [nombre, valor] of indicadoresValidos) {
      resumen.push(`• ${icono(clave(nombre))} *${limpio(nombre)}:* ${limpio(valor)}`);
    }
  }

  const grupo = ['estado', 'registro', 'operación', 'categoría']
    .map((campo) => columnas.findIndex((columna) => clave(columna) === campo))
    .find((i) => i >= 0);
  if (grupo != null) {
    const cantidades = new Map();
    for (const fila of filas) {
      const valor = clave(limpio(fila[grupo]));
      if (valor) cantidades.set(valor, (cantidades.get(valor) || 0) + 1);
    }
    const entradas = [...cantidades].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'));
    const clavesIndicadores = new Set(indicadoresValidos.map(([nombre]) => clave(nombre)));
    const adicionales = entradas.filter(([valor]) => !clavesIndicadores.has(valor) && !clavesIndicadores.has(valor + 's'));
    if (adicionales.length) {
      resumen.push('', `📌 *POR ${limpio(columnas[grupo]).toUpperCase()}*`);
      adicionales.slice(0, 8).forEach(([valor, cantidad]) => {
        resumen.push(`• ${icono(valor)} *${valor.charAt(0).toLocaleUpperCase('es') + valor.slice(1)}:* ${cantidad}`);
      });
      const otros = adicionales.slice(8).reduce((total, [, cantidad]) => total + cantidad, 0);
      if (otros) resumen.push(`• 🔹 *Otros:* ${otros}`);
    }
  }

  const indicador = columnas.findIndex((c) => clave(c) === 'indicador');
  const cantidad = columnas.findIndex((c) => clave(c) === 'cantidad');
  if (indicador >= 0 && cantidad >= 0) {
    resumen.push('', '📌 *RESUMEN*');
    for (const fila of filas) {
      const nombre = limpio(fila[indicador]);
      if (nombre) resumen.push(`• ${icono(clave(nombre))} *${nombre}:* ${limpio(fila[cantidad])}`);
    }
  }

  const moneda = columnas.findIndex((c) => clave(c) === 'moneda');
  const saldo = columnas.findIndex((c) => clave(c) === 'saldo');
  if (moneda >= 0 && saldo >= 0) {
    const totales = new Map();
    for (const fila of filas) {
      const divisa = limpio(fila[moneda]).toUpperCase();
      const valor = fila[saldo];
      if (divisa && typeof valor === 'number' && Number.isFinite(valor)) totales.set(divisa, (totales.get(divisa) || 0) + valor);
    }
    if (totales.size) {
      resumen.push('', '💰 *SALDOS*');
      for (const [divisa, total] of totales) {
        resumen.push(`• 💰 *Saldo ${divisa}:* ${total.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
      }
    }
  }

  return resumen.join('\n');
}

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

export function detallePermisoWhatsApp({ personal, codigo, grupo, tipo, estado, inicio, fin, dias, referencia }) {
  return [
    `👤 *Trabajador:* ${limpio(personal) || 'Sin identificar'}`,
    codigo && `🪪 *Código del trabajador:* ${limpio(codigo)}`,
    grupo && `👥 *Grupo:* ${limpio(grupo)}`,
    tipo && `📄 *Tipo de permiso:* ${limpio(tipo)}`,
    estado && `${icono(clave(estado))} *Estado:* ${limpio(estado)}`,
    inicio && `📅 *Inicio:* ${formatearFechaCorta(inicio)}`,
    (fin || inicio) && `🏁 *Último día:* ${formatearFechaCorta(fin || inicio)}`,
    dias != null && `⏱️ *Duración:* ${dias} ${Number(dias) === 1 ? 'día calendario' : 'días calendario'}`,
    referencia && `🔖 *Folio:* ${limpio(referencia)}`,
  ].filter(Boolean);
}

export function mensajeReporteWhatsApp({ titulo, columnas, filas, indicadores, fecha, filtros = [], columnasDetalle = [], esReportePermisos = false, esResumenDescansos = false }) {
  const resumen = [
    '*SISTEMA DE ESCOLTAS*',
    '🛡️ _Seguridad y Vigilancia_',
    SEP,
    `📋 *REPORTE DE ${limpio(titulo).toUpperCase()}*`,
    `📅 *Emitido:* ${formatearFechaCorta(fecha)}`,
  ];

  if (esResumenDescansos) {
    if (filtros.length) resumen.push(`🔎 *Filtros:* ${filtros.map(limpio).join(' · ')}`);
    const metricas = columnas.filter((columna) => /descanso|rotación/i.test(columna));
    for (const fila of filas) {
      const sujeto = fila[columnas.indexOf('Personal')];
      const grupo = fila[columnas.indexOf('Grupo')];
      resumen.push('', `${sujeto ? '👤' : '👥'} *${[sujeto, grupo].filter(Boolean).map(limpio).join(' · ') || 'Descansos'}*`,
        ...metricas.map((columna) => `• *${columna}:* ${limpio(fila[columnas.indexOf(columna)]) || '—'}`));
    }
    return resumen.join('\n');
  }

  if (esReportePermisos && filas.length) {
    const indice = (campo) => columnas.indexOf(campo);
    resumen.push('', filas.length === 1 ? '*DATOS DEL TRABAJADOR*' : `*PERMISOS DEL PERSONAL (${filas.length})*`);
    for (const fila of filas) {
      resumen.push(...detallePermisoWhatsApp({
        personal: fila[indice('Personal')], codigo: fila[indice('Código')], grupo: fila[indice('Grupo')],
        tipo: fila[indice('Tipo')], estado: fila[indice('Estado')],
        inicio: fila[indice('Inicio')], fin: fila[indice('Fin')],
        dias: fila[indice('Días calendario')], referencia: fila[indice('Folio')],
      }), '');
    }
    if (filtros.length) resumen.push(`🔎 *Filtros:* ${filtros.map(limpio).join(' · ')}`);
    return resumen.join('\n').trimEnd();
  }

  const indicesFecha = columnas.flatMap((c, i) => (['fecha', 'inicio', 'fin', 'ingreso', 'fecha de pago', 'inicio del período'].includes(clave(c)) ? [i] : []));
  const fechas = filas.flatMap((fila) => indicesFecha.map((i) => String(fila[i] ?? '').slice(0, 10)))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d))).sort();
  if (fechas.length) {
    const desde = formatearFechaCorta(fechas[0]);
    const hasta = formatearFechaCorta(fechas.at(-1));
    resumen.push(`🗓️ *Período:* ${desde === hasta ? desde : `${desde} al ${hasta}`}`);
  }
  resumen.push(`📊 *Registros:* ${filas.length}`);
  if (filtros.length) resumen.push(`🔎 *Filtros:* ${filtros.map(limpio).join(' · ')}`);

  const indicadoresValidos = (indicadores || []).filter(([nombre, valor]) => clave(nombre) !== 'registros' && valor != null && String(valor).trim() !== '');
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

  const grupoPersonal = columnas.findIndex((c) => ['grupo', 'equipo', 'clasificación'].includes(clave(c)));
  const codigoPersonal = columnas.findIndex((c) => clave(c) === 'código');
  const integrante = columnas.findIndex((c) => ['nombre', 'personal', 'trabajador'].includes(clave(c)));
  const ubicacion = columnas.findIndex((c) => ['ubicación operativa', 'ubicación', 'destino'].includes(clave(c)));
  if (grupoPersonal >= 0 && integrante >= 0 && filas.length) {
    const grupos = new Map();
    for (const fila of filas) {
      const nombre = limpio(fila[grupoPersonal]) || 'Sin grupo';
      const miembros = grupos.get(nombre) ?? new Map();
      const persona = limpio(fila[integrante]);
      const lugar = limpio(fila[ubicacion]);
      if (persona) {
        const id = limpio(fila[codigoPersonal]) || persona;
        const ficha = miembros.get(id) ?? { persona, lugares: new Set() };
        if (lugar) ficha.lugares.add(lugar);
        miembros.set(id, ficha);
      }
      grupos.set(nombre, miembros);
    }
    const totalGrupos = [...grupos.keys()].filter((nombre) => nombre !== 'Sin grupo').length;
    resumen.push('', `👥 *GRUPOS E INTEGRANTES (${totalGrupos} grupos)*`);
    for (const [nombre, miembros] of grupos) {
      resumen.push(`*${nombre} · ${miembros.size} integrantes*`);
      for (const { persona, lugares } of miembros.values()) {
        resumen.push(`• ${persona}${ubicacion >= 0 ? ' — ' + ([...lugares].join(', ') || 'Sin ubicación registrada') : ''}`);
      }
    }
  } else if (ubicacion >= 0 && filas.length) {
    const ubicaciones = new Map();
    for (const fila of filas) {
      const lugar = limpio(fila[ubicacion]) || 'Sin ubicación registrada';
      ubicaciones.set(lugar, (ubicaciones.get(lugar) ?? 0) + 1);
    }
    resumen.push('', '📍 *POR UBICACIÓN*');
    for (const [lugar, total] of ubicaciones) resumen.push(`• *${lugar}:* ${total}`);
  }

  if (filas.length === 1) {
    const detalles = columnas.flatMap((campo, i) => {
      if (!columnasDetalle.includes(campo) || ['dirección', 'cédula', 'domicilio'].includes(clave(campo))) return [];
      const valor = limpio(filas[0][i]);
      return valor ? [`• *${limpio(campo)}:* ${valor}`] : [];
    });
    if (detalles.length) resumen.push('', '📝 *DETALLE*', ...detalles);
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

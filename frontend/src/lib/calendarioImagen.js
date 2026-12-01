import { catalogoEquipos } from './equipos.js';
import { descansoProgramado, tramosCalendario } from './rotacion.js';

function categoriaEquipo(escolta) {
  const etiqueta = escolta?.notas?.match(/\[CAT:([^\]]+)\]/)?.[1];
  if (etiqueta) return etiqueta;
  if (escolta?.codigo?.startsWith('SEG')) return 'seguridad';
  if (escolta?.codigo?.startsWith('CHO')) return 'chofer';
  return 'escolta';
}

function nombreCompleto(registro) {
  if (!registro) return 'Sin nombre';
  return [registro.nombres, registro.apellidos].filter(Boolean).join(' ').trim() || registro.full_name || 'Sin nombre';
}

const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const COLORES_LIBRE = ['#ff8c00', '#ffd700', '#c0c0c0', '#ffeb80', '#ffb800', '#ff6600', '#f2f2f2', '#a6a6a6'];
const FORMATO_MES = new Intl.DateTimeFormat('es-VE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const FORMATO_HOY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' });

function cubre(registro, fecha, indefinido = false) {
  return Boolean(
    registro?.fecha_inicio
    && registro.fecha_inicio <= fecha
    && (registro.fecha_fin || (indefinido ? '9999-12-31' : registro.fecha_inicio)) >= fecha
  );
}

export function mesActualCaracas() {
  return FORMATO_HOY.format(new Date()).slice(0, 7);
}

export function construirMatrizCalendario({
  escoltas = [],
  permisos = [],
  asignaciones = [],
  rotacion = null,
  categorias = [],
  mes = mesActualCaracas(),
  grupoId = 'todos',
}) {
  const mesSeguro = /^\d{4}-\d{2}$/.test(mes) ? mes : mesActualCaracas();
  const [anioStr, mesStr] = mesSeguro.split('-');
  const anio = Number(anioStr);
  const mesIndice = Number(mesStr) - 1;
  const ultimoDia = new Date(Date.UTC(anio, mesIndice + 1, 0)).getUTCDate();
  const fechas = Array.from({ length: ultimoDia }, (_, i) => `${mesSeguro}-${String(i + 1).padStart(2, '0')}`);

  const permisosPorEscolta = new Map();
  for (const permiso of permisos || []) {
    if (!['pendiente', 'aprobado'].includes(permiso?.estado)) continue;
    const lista = permisosPorEscolta.get(permiso.escolta_id) || [];
    lista.push(permiso);
    permisosPorEscolta.set(permiso.escolta_id, lista);
  }

  const asignacionesPorEscolta = new Map();
  for (const asignacion of asignaciones || []) {
    const lista = asignacionesPorEscolta.get(asignacion.escolta_id) || [];
    lista.push(asignacion);
    asignacionesPorEscolta.set(asignacion.escolta_id, lista);
  }

  const catalogo = catalogoEquipos(categorias).filter((g) => g.id !== 'todos');
  const etiquetasPorId = new Map(catalogo.map((g) => [g.id, g.label]));

  const filasBase = (escoltas || []).map((escolta) => {
    const permisosEscolta = permisosPorEscolta.get(escolta.id) || [];
    const descansos = permisosEscolta.filter((p) => p.estado === 'aprobado');
    const asigs = asignacionesPorEscolta.get(escolta.id) || [];
    const estados = fechas.map((fecha) => {
      const libre = descansoProgramado(escolta.estado === 'activo' ? rotacion : null, escolta.id, fecha);
      if (libre === true || descansos.some((p) => cubre(p, fecha))) return 'libre';
      if (libre === false || asigs.some((a) => cubre(a, fecha, a.estado !== 'finalizada'))) return 'activo';
      return 'pendiente';
    });
    const pendientes = fechas.map((fecha) =>
      permisosEscolta.some((p) => p.estado === 'pendiente' && cubre(p, fecha))
    );
    const equipoId = categoriaEquipo(escolta);
    return {
      id: escolta.id,
      nombre: nombreCompleto(escolta),
      activo: escolta.estado === 'activo',
      equipoId,
      equipoLabel: etiquetasPorId.get(equipoId) || String(equipoId || 'OTRO').toUpperCase(),
      estados,
      pendientes,
    };
  });

  const filtradas = grupoId && grupoId !== 'todos'
    ? filasBase.filter((f) => f.equipoId === grupoId)
    : filasBase;

  const conTramos = tramosCalendario(filtradas).sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
  );

  const ordenGrupos = [...catalogo.map((g) => g.id)];
  const mapaGrupos = new Map();
  for (const fila of conTramos) {
    if (!mapaGrupos.has(fila.equipoId)) {
      mapaGrupos.set(fila.equipoId, { id: fila.equipoId, label: fila.equipoLabel, filas: [] });
      if (!ordenGrupos.includes(fila.equipoId)) ordenGrupos.push(fila.equipoId);
    }
    mapaGrupos.get(fila.equipoId).filas.push(fila);
  }

  const grupos = ordenGrupos
    .map((id) => mapaGrupos.get(id))
    .filter(Boolean);

  const tituloMes = FORMATO_MES.format(new Date(Date.UTC(anio, mesIndice, 1)));
  return {
    mes: mesSeguro,
    tituloMes: tituloMes.charAt(0).toUpperCase() + tituloMes.slice(1),
    anio,
    mesIndice,
    fechas,
    hoy: FORMATO_HOY.format(new Date()),
    grupos,
    totalPersonal: conTramos.length,
    grupoLabel: grupoId === 'todos'
      ? 'Todos los grupos (agrupado)'
      : (etiquetasPorId.get(grupoId) || String(grupoId).toUpperCase()),
  };
}

function redondearRect(ctx, x, y, w, h, r) {
  const radio = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radio, y);
  ctx.arcTo(x + w, y, x + w, y + h, radio);
  ctx.arcTo(x + w, y + h, x, y + h, radio);
  ctx.arcTo(x, y + h, x, y, radio);
  ctx.arcTo(x, y, x + w, y, radio);
  ctx.closePath();
}

function ajustarTexto(ctx, texto, maxWidth) {
  if (ctx.measureText(texto).width <= maxWidth) return texto;
  let salida = texto;
  while (salida.length > 1 && ctx.measureText(salida + '…').width > maxWidth) {
    salida = salida.slice(0, -1);
  }
  return salida + '…';
}

export async function generarImagenCalendarioDescansos(opciones) {
  const matriz = construirMatrizCalendario(opciones);
  if (!matriz.totalPersonal) {
    throw new Error('No hay personal en el grupo seleccionado para generar el calendario.');
  }

  const padding = 24;
  const colNombre = 260;
  const colDia = 34;
  const tablaAncho = colNombre + matriz.fechas.length * colDia;
  const ancho = Math.max(920, tablaAncho + padding * 2);

  const altoHeader = 88;
  const altoLeyenda = 30;
  const altoCabeceraTabla = 42;
  const altoGrupo = 30;
  const altoFila = 34;
  const altoFooter = 34;

  const totalFilasGrupo = matriz.grupos.length;
  const altoTabla = altoCabeceraTabla
    + totalFilasGrupo * altoGrupo
    + matriz.totalPersonal * altoFila;
  const alto = padding * 2 + altoHeader + altoLeyenda + altoTabla + altoFooter;

  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = ancho * dpr;
  canvas.height = alto * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  // Fondo general
  ctx.fillStyle = '#0f141b';
  ctx.fillRect(0, 0, ancho, alto);

  // Membrete superior
  ctx.fillStyle = '#181e27';
  redondearRect(ctx, padding, padding, ancho - padding * 2, altoHeader - 10, 10);
  ctx.fill();
  ctx.strokeStyle = '#333944';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Barra lateral naranja
  ctx.fillStyle = '#ff8a00';
  redondearRect(ctx, padding, padding, 6, altoHeader - 10, 3);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText('CALENDARIO DE DESCANSOS Y TRABAJO', padding + 20, padding + 28);

  ctx.fillStyle = '#ffd700';
  ctx.font = '600 13px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText(`${matriz.tituloMes}  ·  Grupo: ${matriz.grupoLabel}  ·  ${matriz.totalPersonal} efectivos`, padding + 20, padding + 52);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const fechaGen = `Generado: ${new Date().toLocaleString('es-VE')}`;
  const anchoGen = ctx.measureText(fechaGen).width;
  ctx.fillText(fechaGen, ancho - padding - 16 - anchoGen, padding + 28);

  // Leyenda
  let y = padding + altoHeader;
  ctx.font = '600 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  const itemsLeyenda = [
    { color: '#ff8c00', texto: 'Barra · Libre (descanso)', pill: true },
    { color: '#6ee7b7', texto: 'A · Activo' },
    { color: '#fcd34d', texto: 'P · Permiso pendiente' },
    { color: '#64748b', texto: '— · Sin programación' },
  ];
  let lx = padding;
  for (const item of itemsLeyenda) {
    if (item.pill) {
      ctx.fillStyle = item.color;
      redondearRect(ctx, lx, y + 4, 14, 12, 3);
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(item.texto, lx + 20, y + 14);
      lx += 20 + ctx.measureText(item.texto).width + 20;
    } else {
      ctx.fillStyle = item.color;
      ctx.fillText(item.texto, lx, y + 14);
      lx += ctx.measureText(item.texto).width + 20;
    }
  }
  y += altoLeyenda;

  // Cabecera de tabla
  const xTabla = padding;
  ctx.fillStyle = '#2b3038';
  ctx.fillRect(xTabla, y, tablaAncho, altoCabeceraTabla);
  ctx.strokeStyle = '#333944';
  ctx.strokeRect(xTabla, y, tablaAncho, altoCabeceraTabla);

  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 12px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText('Escolta / Personal', xTabla + 12, y + 25);

  matriz.fechas.forEach((fecha, i) => {
    const cx = xTabla + colNombre + i * colDia;
    const esHoy = fecha === matriz.hoy;
    if (esHoy) {
      ctx.fillStyle = '#543018';
      ctx.fillRect(cx, y, colDia, altoCabeceraTabla);
    }
    ctx.strokeStyle = '#333944';
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(cx, y + altoCabeceraTabla);
    ctx.stroke();

    const diaSemana = DIAS_SEMANA[new Date(Date.UTC(matriz.anio, matriz.mesIndice, i + 1)).getUTCDay()];
    ctx.textAlign = 'center';
    ctx.fillStyle = esHoy ? '#ffd700' : '#94a3b8';
    ctx.font = '10px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.fillText(diaSemana, cx + colDia / 2, y + 15);
    ctx.fillStyle = esHoy ? '#ffd700' : '#f1f5f9';
    ctx.font = 'bold 12px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.fillText(String(i + 1), cx + colDia / 2, y + 32);
    ctx.textAlign = 'left';
  });
  y += altoCabeceraTabla;

  // Grupos y filas
  for (const grupo of matriz.grupos) {
    // Cabecera de grupo
    ctx.fillStyle = '#1b2430';
    ctx.fillRect(xTabla, y, tablaAncho, altoGrupo);
    ctx.fillStyle = '#ff8a00';
    ctx.fillRect(xTabla, y, 4, altoGrupo);
    ctx.strokeStyle = '#333944';
    ctx.strokeRect(xTabla, y, tablaAncho, altoGrupo);

    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.fillText(`GRUPO: ${grupo.label}  (${grupo.filas.length} ${grupo.filas.length === 1 ? 'efectivo' : 'efectivos'})`, xTabla + 12, y + 19);
    y += altoGrupo;

    for (const fila of grupo.filas) {
      ctx.fillStyle = '#23272e';
      ctx.fillRect(xTabla, y, colNombre, altoFila);
      ctx.fillStyle = '#272c34';
      ctx.fillRect(xTabla + colNombre, y, tablaAncho - colNombre, altoFila);

      // Punto activo/inactivo
      ctx.beginPath();
      ctx.arc(xTabla + 14, y + altoFila / 2, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = fila.activo ? '#34d399' : '#64748b';
      ctx.fill();

      // Nombre
      ctx.fillStyle = '#e7ecf3';
      ctx.font = '600 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      const nombreCorto = ajustarTexto(ctx, fila.nombre, colNombre - 32);
      ctx.fillText(nombreCorto, xTabla + 24, y + altoFila / 2 + 4);

      // Celdas de días
      for (const tramo of fila.tramos) {
        const tx = xTabla + colNombre + tramo.inicio * colDia;
        const tw = tramo.dias * colDia;

        if (tramo.estado === 'libre') {
          const color = COLORES_LIBRE[tramo.color % COLORES_LIBRE.length];
          ctx.fillStyle = color;
          redondearRect(ctx, tx + 2, y + 5, tw - 4, altoFila - 10, 5);
          ctx.fill();

          ctx.fillStyle = '#141414';
          ctx.font = 'bold 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
          ctx.textAlign = 'center';
          const etiqueta = tramo.dias > 1 ? `${tramo.dias} d · Libre` : 'L';
          ctx.fillText(ajustarTexto(ctx, etiqueta, tw - 8), tx + tw / 2, y + altoFila / 2 + 4);
          ctx.textAlign = 'left';
        } else {
          for (let offset = 0; offset < tramo.dias; offset++) {
            const idx = tramo.inicio + offset;
            const cx = xTabla + colNombre + idx * colDia;
            const fecha = matriz.fechas[idx];
            if (fecha === matriz.hoy) {
              ctx.fillStyle = '#30281f';
              ctx.fillRect(cx, y, colDia, altoFila);
            }
            const tienePendiente = fila.pendientes[idx];
            ctx.textAlign = 'center';
            if (tienePendiente) {
              ctx.fillStyle = '#fcd34d';
              ctx.font = 'bold 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
              ctx.fillText('P', cx + colDia / 2, y + altoFila / 2 + 4);
            } else if (tramo.estado === 'activo') {
              ctx.fillStyle = '#6ee7b7';
              ctx.font = '600 11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
              ctx.fillText('A', cx + colDia / 2, y + altoFila / 2 + 4);
            } else {
              ctx.fillStyle = '#64748b';
              ctx.font = '11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
              ctx.fillText('—', cx + colDia / 2, y + altoFila / 2 + 4);
            }
            ctx.textAlign = 'left';
          }
        }
      }

      // Líneas divisorias de celda
      ctx.strokeStyle = '#333944';
      ctx.lineWidth = 1;
      ctx.strokeRect(xTabla, y, tablaAncho, altoFila);
      for (let i = 0; i <= matriz.fechas.length; i++) {
        const lxCol = xTabla + colNombre + i * colDia;
        ctx.beginPath();
        ctx.moveTo(lxCol, y);
        ctx.lineTo(lxCol, y + altoFila);
        ctx.stroke();
      }
      y += altoFila;
    }
  }

  // Pie de página
  ctx.fillStyle = '#94a3b8';
  ctx.font = '11px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
  ctx.fillText('Sistema de Escoltas · Calendario agrupado por equipos de Personal', padding, y + 22);

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((resultado) => {
      if (resultado) resolve(resultado);
      else reject(new Error('No se pudo renderizar la imagen del calendario.'));
    }, 'image/png');
  });

  const slugGrupo = String(matriz.grupoLabel || 'todos')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return {
    blob,
    nombreArchivo: `calendario-descansos-${matriz.mes}-${slugGrupo}.png`,
    totalPersonal: matriz.totalPersonal,
    totalGrupos: matriz.grupos.length,
  };
}

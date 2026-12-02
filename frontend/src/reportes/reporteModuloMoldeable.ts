export type Celda = string | number | null | undefined;
export type Fila = readonly Celda[];
export type Orientacion = 'auto' | 'portrait' | 'landscape';
type Presentacion = 'tabla' | 'fichas';

export interface Ambito {
  id: string;
  titulo: string;
  columnas: readonly string[];
  filas: readonly Fila[];
  fecha?: string;
  entidad: string;
  dimensiones: readonly string[];
  metricas?: readonly string[];
  moneda?: string;
  aviso?: string;
}

export interface Preferencias {
  grupo: string;
  columnas: string[];
  ordenar: string;
  direccion: 'asc' | 'desc';
  presentacion: Presentacion;
  orientacion: Orientacion;
}

export interface Filtros {
  desde: string;
  hasta: string;
  valores: Record<string, string[]>;
}

export const SIN_DATO = 'Sin dato';
export const DETALLE = 'Detalle';
const REGISTROS = 'Registros';
const PORCENTAJE = 'Participación (%)';
const DIMENSION = 'Grupo';
const MES = 'Mes calendario';
const DIA = 'Día calendario';
const collator = new Intl.Collator('es-VE', { numeric: true, sensitivity: 'base' });
const diaCaracas = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas', year: 'numeric', month: '2-digit', day: '2-digit' });
const horaCaracas = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const instante = (valor: string) => new Date(/[zZ]$|[+-]\d{2}:?\d{2}$/.test(valor) ? valor : valor + '-04:00');

export function fechaReporte(valor: Celda): string {
  if (typeof valor !== 'string') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const fecha = new Date(valor + 'T00:00:00Z');
    return Number.isFinite(+fecha) && fecha.toISOString().slice(0, 10) === valor ? valor : '';
  }
  if (!/^\d{4}-\d{2}-\d{2}T/.test(valor)) return '';
  const fecha = instante(valor);
  return Number.isFinite(+fecha) ? diaCaracas.format(fecha) : '';
}

export const hoyReporte = (ahora = new Date()) => diaCaracas.format(ahora);
const iso = (fecha: Date) => fecha.toISOString().slice(0, 10);
export function atajosFecha(hoy = hoyReporte()) {
  const [anio, mes, dia] = hoy.split('-').map(Number);
  const utc = (m: number, d: number) => iso(new Date(Date.UTC(anio, m, d)));
  return [
    ['Mes actual', utc(mes - 1, 1), utc(mes, 0)],
    ['Mes anterior', utc(mes - 2, 1), utc(mes - 1, 0)],
    ['Últimos 7 días', utc(mes - 1, dia - 6), hoy],
    ['Últimos 30 días', utc(mes - 1, dia - 29), hoy],
    ['Año actual', utc(0, 1), utc(11, 31)],
  ];
}

export function gruposDe(a: Ambito) {
  return [...new Set([DETALLE, a.entidad, ...a.dimensiones, ...(a.fecha ? [DIA, MES] : [])])];
}

export function columnasDe(a: Ambito, grupo: string) {
  return grupo === DETALLE ? [...a.columnas] : [DIMENSION, REGISTROS, PORCENTAJE, ...(a.metricas ?? [])];
}

export function ordenesDe(a: Ambito, grupo: string) {
  return grupo === DETALLE ? [...new Set([a.entidad, ...(a.fecha ? [a.fecha] : []), ...(a.metricas ?? [])])]
    : [DIMENSION, REGISTROS, ...(a.metricas ?? [])];
}

export function preferenciasSeguras(a: Ambito, guardado?: unknown): Preferencias {
  const p = guardado && typeof guardado === 'object' ? guardado as Partial<Preferencias> : {};
  const grupo = p.grupo && gruposDe(a).includes(p.grupo) ? p.grupo : DETALLE;
  const posibles = columnasDe(a, grupo);
  const columnas = Array.isArray(p.columnas) ? [...new Set(p.columnas.filter((c) => posibles.includes(c)))] : [];
  const ordenes = ordenesDe(a, grupo);
  return {
    grupo, columnas: columnas.length ? columnas : posibles,
    ordenar: p.ordenar && ordenes.includes(p.ordenar) ? p.ordenar : a.metricas?.[0] ?? (grupo === DETALLE ? a.fecha ?? a.entidad : REGISTROS),
    direccion: p.direccion === 'asc' ? 'asc' : 'desc',
    presentacion: p.presentacion === 'fichas' ? 'fichas' : 'tabla',
    orientacion: p.orientacion === 'portrait' || p.orientacion === 'landscape' ? p.orientacion : 'auto',
  };
}

const etiqueta = (valor: Celda) => String(valor ?? '').trim() || SIN_DATO;
const numero = (valor: Celda): number | null => typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
const redondear = (n: number) => (Math.round((n + (n >= 0 ? Number.EPSILON : -Number.EPSILON)) * 100) / 100) || 0;
const formatoNumeroReporte = new Intl.NumberFormat('es-VE', { maximumFractionDigits: 4 });

export function formatearCeldaReporte(valor: Celda): string {
  if (valor == null || valor === '') return '—';
  if (typeof valor === 'number' && Number.isFinite(valor)) return formatoNumeroReporte.format(valor);
  return String(valor);
}

export function opcionesDe(a: Ambito) {
  return [...new Set([a.entidad, ...a.dimensiones])].map((nombre) => {
    const indice = a.columnas.indexOf(nombre);
    const conteos = new Map<string, number>();
    a.filas.forEach((fila) => {
      const valor = etiqueta(fila[indice]);
      conteos.set(valor, (conteos.get(valor) ?? 0) + 1);
    });
    return { nombre, opciones: [...conteos].sort(([x], [y]) => collator.compare(x, y)) };
  });
}

/**
 * Motor puro y determinista de reportes dinámicos (sin Supabase ni DOM).
 * Supuestos de negocio:
 * - Zona horaria operativa: America/Caracas (UTC-4) para marcas ISO con hora.
 * - Rangos de fecha con extremos inclusivos [desde, hasta]; filas sin fecha solo entran cuando el rango está abierto.
 * - Los montos conservan la moneda registrada; si conviven múltiples monedas o moneda nula, los totales y KPIs se desglosan por divisa sin convertir tasas implícitamente.
 * - División por cero y métricas sin valores válidos devuelven `null` en promedios/totales y `0` en porcentajes para evitar `NaN`/`Infinity`.
 * - En modos agrupados se ocultan automáticamente todos los campos exclusivos de detalle.
 */
export function moldearReporte(a: Ambito, filtros: Filtros, p: Preferencias) {
  const indices = new Map(a.columnas.map((c, i) => [c, i]));
  const dato = (fila: Fila, clave: string) => fila[indices.get(clave) ?? -1];
  const filtrosActivos = Object.entries(filtros.valores)
    .filter(([nombre, opciones]) => indices.has(nombre) && opciones.length)
    .map(([nombre, opciones]) => [nombre, new Set(opciones)] as const);
  const filtradas = a.filas.filter((fila) => {
    if (a.fecha && (filtros.desde || filtros.hasta)) {
      const fecha = fechaReporte(dato(fila, a.fecha));
      if (!fecha || (filtros.desde && fecha < filtros.desde) || (filtros.hasta && fecha > filtros.hasta)) return false;
    }
    return filtrosActivos.every(([nombre, opciones]) => opciones.has(etiqueta(dato(fila, nombre))));
  });
  const metricas = a.metricas ?? [];
  const monedas = a.moneda ? new Set(filtradas.map((f) => etiqueta(dato(f, a.moneda!)))) : null;
  const unidad = a.moneda && monedas?.size === 1 ? [...monedas][0] : '';
  const noSumar = Boolean(monedas && (monedas.size > 1 || monedas.has(SIN_DATO)));
  const valores = (filas: readonly Fila[], metrica: string) => filas
    .map((fila) => numero(dato(fila, metrica))).filter((v): v is number => v !== null);
  const sumar = (v: number[]) => redondear(v.reduce((acc, n) => acc + n, 0));
  const kpis: [string, Celda][] = [
    [REGISTROS, filtradas.length],
    [a.entidad + ' · distintos', new Set(filtradas.map((fila) => etiqueta(dato(fila, a.entidad))).filter((v) => v !== SIN_DATO)).size],
  ];
  for (const metrica of metricas) {
    const unidades = noSumar ? [...monedas!].sort(collator.compare) : [unidad];
    for (const u of unidades) {
      const v = valores(noSumar ? filtradas.filter((fila) => etiqueta(dato(fila, a.moneda!)) === u) : filtradas, metrica);
      kpis.push([metrica + (u ? ' · ' + u : ''), v.length ? sumar(v) : null],
        ['Promedio ' + metrica + (u ? ' · ' + u : ''), v.length ? redondear(sumar(v) / v.length) : null]);
    }
  }
  const disponibles = columnasDe(a, p.grupo);
  const columnas = p.columnas.filter((c) => disponibles.includes(c));
  const fechaDe = (fila: Fila) => a.fecha ? fechaReporte(dato(fila, a.fecha)) : '';
  let registros: Record<string, Celda>[];
  if (p.grupo === DETALLE) {
    registros = filtradas.map((fila) => Object.fromEntries(a.columnas.map((c) => {
      const valor = dato(fila, c);
      if (c !== a.fecha) return [c, valor];
      const fecha = fechaDe(fila);
      if (fecha && typeof valor === 'string' && valor.includes('T')) {
        return [c, fecha + ' ' + horaCaracas.format(instante(valor))];
      }
      return [c, fecha || null];
    })));
  } else {
    const grupos = new Map<string, { etiqueta: string; filas: Fila[] }>();
    for (const fila of filtradas) {
      const nombre = p.grupo === DIA ? fechaDe(fila) || SIN_DATO : p.grupo === MES
        ? fechaDe(fila).slice(0, 7) || SIN_DATO : etiqueta(dato(fila, p.grupo));
      const moneda = noSumar ? etiqueta(dato(fila, a.moneda!)) : '';
      const clave = JSON.stringify([nombre, moneda]);
      const grupo = grupos.get(clave) ?? { etiqueta: moneda && p.grupo !== a.moneda ? nombre + ' · ' + moneda : nombre, filas: [] };
      grupo.filas.push(fila);
      grupos.set(clave, grupo);
    }
    registros = [...grupos.values()].map(({ etiqueta: nombre, filas }) => ({
      [DIMENSION]: nombre, [REGISTROS]: filas.length,
      [PORCENTAJE]: filtradas.length ? redondear(filas.length / filtradas.length * 100) : 0,
      ...Object.fromEntries(metricas.map((m) => {
        const v = valores(filas, m);
        return [m, v.length ? sumar(v) : null];
      })),
    }));
  }
  const esColumnaNumerica = (c: string) => c === REGISTROS || c === PORCENTAJE || metricas.includes(c);
  const ordenEsNumerico = esColumnaNumerica(p.ordenar);
  const tieKey = p.grupo === DETALLE ? a.entidad : DIMENSION;
  registros.sort((x, y) => {
    const vx = x[p.ordenar], vy = y[p.ordenar];
    const nx = typeof vx === 'number' && Number.isFinite(vx);
    const ny = typeof vy === 'number' && Number.isFinite(vy);
    let orden: number;
    if (nx && ny) {
      orden = p.direccion === 'asc' ? (vx as number) - (vy as number) : (vy as number) - (vx as number);
    } else if (ordenEsNumerico && nx !== ny) {
      orden = nx ? -1 : 1;
    } else {
      const cmp = collator.compare(etiqueta(vx), etiqueta(vy));
      orden = p.direccion === 'asc' ? cmp : -cmp;
    }
    return orden || collator.compare(etiqueta(x[tieKey]), etiqueta(y[tieKey]));
  });
  const columnaEtiqueta = columnas.find((c) => c === DIMENSION || (![REGISTROS, PORCENTAJE].includes(c) && !metricas.includes(c)));
  const totales: Celda[] = columnas.map((c) => {
    if (c === columnaEtiqueta) return 'TOTAL';
    if (c === REGISTROS) return filtradas.length;
    if (c === PORCENTAJE) return filtradas.length ? 100 : 0;
    if (!metricas.includes(c) || noSumar) return null;
    const v = valores(filtradas, c);
    return v.length ? sumar(v) : null;
  });
  const columnaUnidad = columnas.find((c) => c === a.moneda) ?? columnaEtiqueta;
  const totalesPorMoneda = noSumar && columnaUnidad && columnas.some((c) => metricas.includes(c))
    ? [...monedas!].sort(collator.compare).map((u) => {
      const filas = filtradas.filter((f) => etiqueta(dato(f, a.moneda!)) === u);
      return columnas.map((c) => {
        if (c === columnaUnidad) return 'TOTAL · ' + u;
        if (!metricas.includes(c)) return null;
        const v = valores(filas, c);
        return v.length ? sumar(v) : null;
      });
    }) : [];
  const ranking = [...filtradas.reduce((res, fila) => {
    const clave = etiqueta(dato(fila, a.entidad));
    if (clave !== SIN_DATO) res.set(clave, (res.get(clave) ?? 0) + 1);
    return res;
  }, new Map<string, number>())].sort(([a, n], [b, m]) => m - n || collator.compare(a, b)).slice(0, 5);
  const columnasNumericas = columnas.map((c, idx) => esColumnaNumerica(c) ? idx : -1).filter((idx) => idx >= 0);
  return {
    columnas, columnasNumericas, filas: registros.map((fila) => columnas.map((c) => fila[c])), totales, totalesPorMoneda, kpis, ranking,
    filasFuente: filtradas, cantidad: filtradas.length, monedasMixtas: noSumar, periodo: a.fecha ? [filtros.desde || 'Sin inicio', filtros.hasta || 'Sin fin'].join(' a ') : 'No aplica',
    filtros: filtrosActivos.map(([nombre, valores]) => nombre + ': ' + [...valores].join(', ')),
    agrupacion: p.grupo,
    orden: p.ordenar + (p.direccion === 'asc' ? ' ↑' : ' ↓'),
    ordenTexto: p.ordenar + (p.direccion === 'asc' ? ' (Ascendente)' : ' (Descendente)'),
  };
}

export type ModeloReporte = ReturnType<typeof moldearReporte>;

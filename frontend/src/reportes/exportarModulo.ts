import { generarPdf, generarCsv } from '../lib/reportes.js';
import { formatearCeldaReporte } from './reporteModuloMoldeable.ts';
import type { Celda, ModeloReporte, Preferencias } from './reporteModuloMoldeable.ts';

export function datosExportables(modelo: ModeloReporte) {
  return { columnas: modelo.columnas, filas: modelo.filas, totales: modelo.totales, desglose: modelo.totalesPorMoneda };
}

function metadatosPdf(modelo: ModeloReporte): [string, Celda][] {
  return [
    ['Período', modelo.periodo],
    ['Agrupación', modelo.agrupacion],
    ['Orden', modelo.ordenTexto],
    ...(modelo.filtros.length ? modelo.filtros.map((f): [string, Celda] => ['Filtro activo', f]) : [['Filtros', 'Sin filtros adicionales'] as [string, Celda]]),
    ...(modelo.monedasMixtas ? [['Monedas', 'Importes separados por moneda en el resumen.'] as [string, Celda]] : []),
    ...(modelo.ranking.some(([, cantidad]) => cantidad > 1)
      ? [['Top entidades', modelo.ranking.filter(([, c]) => c > 1).map(([n, c]) => `${n} (${c})`).join(' · ')] as [string, Celda]]
      : []),
  ];
}

function resumenExcel(modelo: ModeloReporte): [string, Celda][] {
  return [
    ['Período', modelo.periodo], ['Agrupación', modelo.agrupacion], ['Orden', modelo.ordenTexto],
    ...modelo.filtros.map((f): [string, Celda] => ['Filtro', f]), ...modelo.kpis,
    ...(modelo.monedasMixtas ? [['Monedas', 'Importes separados por moneda en el resumen.'] as [string, Celda]] : []),
    ...modelo.ranking.filter(([, cantidad]) => cantidad > 1).map(([nombre, cantidad]): [string, Celda] => ['Registros · ' + nombre, cantidad]),
  ];
}

const formatoNumero = (n: number) => {
  if (Number.isInteger(n)) return '#,##0';
  const dec = Math.round(Math.abs(n) * 10000) % 100;
  return dec === 0 ? '#,##0.00' : '#,##0.0000';
};

const celdaPdf = (valor: Celda): string => {
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor.split('-').reverse().join('/');
  return valor == null || valor === '' ? '' : formatearCeldaReporte(valor);
};

export function esErrorCargaReporte(error: unknown) {
  return error instanceof Error
    && /dynamically imported module|importing a module script failed|failed to load module script|unable to preload css/i.test(error.message);
}

export async function exportarPDF(titulo: string, modelo: ModeloReporte, p: Preferencias, {
  firmas = [], mostrarAlcance = true,
}: { firmas?: (string | { texto: string; imagen: string })[]; mostrarAlcance?: boolean } = {}) {
  const tarjetas = modelo.kpis.map(([nombre, valor]) => [nombre, formatearCeldaReporte(valor)]);
  return generarPdf({
    titulo,
    columnas: modelo.columnas,
    filas: modelo.filas.map((fila) => fila.map(celdaPdf)),
    totales: modelo.totales.map(celdaPdf),
    desglose: modelo.totalesPorMoneda.map((fila) => fila.map(celdaPdf)),
    tarjetas,
    metadatos: mostrarAlcance ? metadatosPdf(modelo) : [],
    columnasDerecha: modelo.columnasNumericas,
    orientacion: p.orientacion,
    presentacion: p.presentacion,
    firmas,
  });
}

const BORDE_CELDA = {
  top: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
};

const BORDE_TOTAL = {
  top: { style: 'medium' as const, color: { argb: 'FF475569' } },
  bottom: { style: 'double' as const, color: { argb: 'FF475569' } },
  left: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin' as const, color: { argb: 'FFCBD5E1' } },
};

export async function exportarExcel(titulo: string, modelo: ModeloReporte) {
  const { default: ExcelJS } = await import('exceljs');
  if (modelo.filas.length + modelo.totalesPorMoneda.length > 1_048_574) throw new Error('El reporte supera el límite de filas de Excel. Reduce el rango o usa CSV.');
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Sistema Escoltas';
  libro.created = new Date();
  const resumenHoja = libro.addWorksheet('Resumen', { views: [{ state: 'frozen', ySplit: 1 }] });
  resumenHoja.columns = [{ header: 'Indicador', width: 36 }, { header: titulo, width: 56 }];
  resumenHoja.addRows(resumenExcel(modelo));
  resumenHoja.eachRow((fila, n) => {
    if (n === 1) return;
    fila.alignment = { vertical: 'middle', wrapText: true };
    const lineas = Math.max(1, Math.ceil(String(fila.getCell(1).value ?? '').length / 32), Math.ceil(String(fila.getCell(2).value ?? '').length / 52));
    fila.height = Math.max(19, Math.min(240, lineas * 16));
    fila.getCell(1).font = { bold: true, color: { argb: 'FF1E293B' } };
    const celda = fila.getCell(2);
    if (typeof celda.value === 'number') {
      celda.numFmt = formatoNumero(celda.value);
      celda.alignment = { horizontal: 'right', vertical: 'middle' };
    }
    fila.eachCell((c) => {
      c.border = BORDE_CELDA;
      if (n % 2 === 0) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    });
  });

  const hoja = libro.addWorksheet('Datos', { views: [{ state: 'frozen', ySplit: 1 }] });
  const numericas = new Set(modelo.columnasNumericas);
  hoja.columns = modelo.columnas.map((header, indice) => {
    const muestra = modelo.filas.slice(0, 100);
    const ancho = Math.max(header.length + 4, ...muestra.map((fila) => String(fila[indice] ?? '').length + 2));
    return { header, width: Math.min(54, Math.max(14, ancho)) };
  });
  hoja.addRows(modelo.filas);
  if (modelo.columnas.length > 0) {
    hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, modelo.filas.length + 1), column: modelo.columnas.length } };
  }
  hoja.eachRow((fila, n) => {
    if (n === 1) return;
    fila.alignment = { wrapText: true, vertical: 'middle' };
    let lineas = 1;
    for (let i = 1; i <= modelo.columnas.length; i++) {
      const celda = fila.getCell(i);
      if (typeof celda.value === 'number') {
        celda.numFmt = formatoNumero(celda.value);
        celda.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (numericas.has(i - 1)) {
        celda.alignment = { horizontal: 'right', vertical: 'middle' };
      }
      const ancho = (hoja.getColumn(i).width ?? 14) - 2;
      lineas = Math.max(lineas, Math.ceil(String(celda.value ?? '').length / ancho));
      if (n % 2 === 0) celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      celda.border = BORDE_CELDA;
    }
    fila.height = Math.min(240, Math.max(19, lineas * 16));
  });
  for (const valores of [modelo.totales, ...modelo.totalesPorMoneda]) {
    const total = hoja.addRow(valores);
    total.height = 22;
    total.font = { bold: true, color: { argb: 'FF0F172A' } };
    for (let i = 1; i <= modelo.columnas.length; i++) {
      const celda = total.getCell(i);
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      celda.border = BORDE_TOTAL;
      if (typeof celda.value === 'number') {
        celda.numFmt = formatoNumero(celda.value);
        celda.alignment = { horizontal: 'right', vertical: 'middle' };
      } else {
        celda.alignment = { horizontal: numericas.has(i - 1) ? 'right' : 'left', vertical: 'middle' };
      }
    }
  }
  for (const pestaña of [resumenHoja, hoja]) {
    const cabecera = pestaña.getRow(1);
    cabecera.height = 24;
    cabecera.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cabecera.alignment = { vertical: 'middle', wrapText: true };
    cabecera.eachCell((celda, idx) => {
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
      if (pestaña === hoja && numericas.has(idx - 1)) {
        celda.alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };
      }
    });
  }
  return libro.xlsx.writeBuffer();
}

export const exportarCSV = (modelo: ModeloReporte) =>
  generarCsv(modelo.columnas, [...modelo.filas, modelo.totales, ...modelo.totalesPorMoneda], ';');

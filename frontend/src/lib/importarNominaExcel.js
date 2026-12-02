import ExcelJS from 'exceljs';
import { nombreCompleto, totalNomina } from './data.js';

const ENCABEZADOS = ['ID recibo', 'Código', 'Trabajador', 'Sueldo base USD', 'Bono puntual USD', 'Bono permanente USD', 'Descuentos USD'];
const MARCA_BONO = /^\[BONO_PERMANENTE:(\d+(?:\.\d{1,2})?)\][ \t]*/;

export async function plantillaNominaExcel(periodo, detalles, personas) {
  const libro = new ExcelJS.Workbook();
  const info = libro.addWorksheet('Período');
  info.columns = [{ width: 29 }, { width: 58 }];
  info.addRows([['ID del período', periodo.id], ['Período', periodo.nombre],
    ['Instrucciones', 'Edita las cuatro columnas de importes en Nómina. Sueldo, bonos y descuentos en USD.'],
    ['Importante', 'Conserva los identificadores. Usa 0 si no hay bono o descuento. Las horas extras se conservan.']]);
  info.getColumn(2).alignment = { wrapText: true, vertical: 'middle' };
  info.getRow(3).height = 34;
  info.getRow(4).height = 34;
  const hoja = libro.addWorksheet('Nómina', { views: [{ state: 'frozen', ySplit: 1 }] });
  hoja.columns = ENCABEZADOS.map((header, i) => ({ header, width: [39, 16, 47, 21, 21, 23, 19][i] }));
  hoja.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  hoja.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  for (const d of detalles) {
    const p = personas[d.escolta_id];
    const permanente = Number(d.notas?.match(MARCA_BONO)?.[1]) || 0;
    hoja.addRow([d.id, p?.codigo ?? '', nombreCompleto(p), Number(d.sueldo_base) || 0,
      Math.round(((Number(d.bonos) || 0) - permanente) * 100) / 100, permanente, Number(d.descuentos) || 0]);
  }
  for (const i of [4, 5, 6, 7]) hoja.getColumn(i).numFmt = '0.00';
  return libro.xlsx.writeBuffer();
}

function importe(celda, etiqueta) {
  const texto = typeof celda === 'number' || typeof celda === 'string' ? String(celda).trim().replace(',', '.') : '';
  const valor = Number(texto);
  if (!/^\d+(?:\.\d{1,2})?$/.test(texto) || valor > 1_000_000_000) {
    throw new Error(etiqueta + ' debe ser un importe entre 0 y 1.000.000.000 con hasta dos decimales.');
  }
  return valor;
}

export async function leerNominaExcel(bytes, periodo, detalles, personas) {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(bytes);
  const hoja = libro.getWorksheet('Nómina');
  if (libro.getWorksheet('Período')?.getCell('B1').value !== periodo.id || !hoja) {
    throw new Error('Usa la plantilla Excel del período seleccionado.');
  }
  const columnas = new Map();
  const errores = [];
  hoja.getRow(1).eachCell((celda, indice) => {
    const encabezado = String(celda.value ?? '').trim();
    if (!ENCABEZADOS.includes(encabezado)) errores.push(`${celda.address}: columna no reconocida «${encabezado}».`);
    else if (columnas.has(encabezado)) errores.push(`${celda.address}: columna duplicada «${encabezado}».`);
    else columnas.set(encabezado, indice);
  });
  for (const encabezado of ENCABEZADOS) {
    if (!columnas.has(encabezado)) errores.push('Falta la columna «' + encabezado + '».');
  }
  if (errores.length) return { cambios: [], errores, filas: [] };
  if (hoja.rowCount > 10_001) throw new Error('El archivo supera las 10.000 filas admitidas.');

  const porId = new Map(detalles.map((d) => [d.id, d]));
  const registros = [];
  const ocurrencias = new Map();
  const celda = (fila, i) => fila.getCell(columnas.get(ENCABEZADOS[i]));
  const texto = (f, i) => String(celda(f, i).value ?? '').trim();
  hoja.eachRow((fila, n) => {
    if (n === 1) return;
    const id = texto(fila, 0);
    registros.push({ fila, id });
    if (id) ocurrencias.set(id, (ocurrencias.get(id) || 0) + 1);
  });

  const cambios = [];
  const filas = registros.map(({ fila, id }) => {
    const incidencias = [];
    const invalidar = (i, mensaje) => incidencias.push(`${celda(fila, i).address} · ${mensaje}`);
    const detalle = porId.get(id);
    const repetida = (ocurrencias.get(id) || 0) > 1;
    const persona = detalle ? personas[detalle.escolta_id] : null;
    if (!detalle || detalle.estado === 'pagado') invalidar(0, 'Este recibo no está pendiente en el período seleccionado.');
    if (repetida) invalidar(0, 'El recibo aparece más de una vez en el archivo.');
    if (detalle && texto(fila, 1) !== String(persona?.codigo ?? '').trim()) invalidar(1, 'El código del trabajador no coincide.');
    const normalizar = (valor) => valor.toLocaleLowerCase('es').replace(/\s+/g, ' ').trim();
    if (persona && normalizar(texto(fila, 2)) !== normalizar(nombreCompleto(persona))) invalidar(2, 'El nombre no coincide con el recibo.');
    const [sueldo, puntual, permanente, descuentos] = ENCABEZADOS.slice(3).map((nombre, i) => {
      try { return importe(celda(fila, i + 3).value, nombre); }
      catch (error) { invalidar(i + 3, error.message); return null; }
    });
    const bonos = puntual == null || permanente == null ? null : Math.round((puntual + permanente) * 100) / 100;
    if (bonos > 1_000_000_000) invalidar(4, 'El total de bonos supera el máximo permitido.');
    let neto = null;
    if (detalle && sueldo != null && bonos != null && descuentos != null) {
      const nota = (detalle.notas ?? '').replace(MARCA_BONO, '');
      const datos = { sueldo_base: sueldo, bonos, descuentos,
        notas: (permanente > 0 ? `[BONO_PERMANENTE:${permanente.toFixed(2)}] ` + nota : nota).trimEnd() || null };
      neto = totalNomina({ ...detalle, ...datos });
      if (neto <= 0) invalidar(6, 'El neto resultante debe ser mayor que cero.');
      if (!incidencias.length) cambios.push({ detalle, trabajador: nombreCompleto(persona), neto, datos });
    }
    return { numero: fila.number, trabajador: persona ? nombreCompleto(persona) : texto(fila, 2) || 'Sin identificar',
      codigo: texto(fila, 1), repetida, incidencias, neto };
  });
  if (!filas.length) errores.push('El archivo no contiene recibos.');
  return { cambios, errores, filas };
}

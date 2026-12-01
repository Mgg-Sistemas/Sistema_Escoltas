import { nombreCompleto, totalNomina } from './data.js';

const ENCABEZADOS = ['ID recibo', 'Código', 'Trabajador', 'Sueldo base USD', 'Bono puntual USD', 'Bono permanente USD', 'Descuentos USD'];
const MARCA_BONO = /^\[BONO_PERMANENTE:(\d+(?:\.\d{1,2})?)\][ \t]*/;

export async function plantillaNominaExcel(periodo, detalles, personas) {
  const { default: ExcelJS } = await import('exceljs');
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
  const { default: ExcelJS } = await import('exceljs');
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(bytes);
  const hoja = libro.getWorksheet('Nómina');
  if (libro.getWorksheet('Período')?.getCell('B1').value !== periodo.id || !hoja) {
    throw new Error('Usa la plantilla Excel del período seleccionado.');
  }
  if (ENCABEZADOS.some((texto, i) => hoja.getRow(1).getCell(i + 1).value !== texto)) {
    throw new Error('Los encabezados de la plantilla fueron modificados.');
  }
  const porId = new Map(detalles.map((d) => [d.id, d]));
  if (hoja.rowCount > 10_001) throw new Error('El archivo supera las 10.000 filas admitidas.');
  const vistos = new Set();
  const errores = [];
  const cambios = [];
  hoja.eachRow((fila, n) => {
    if (n === 1) return;
    try {
      const id = String(fila.getCell(1).value ?? '').trim();
      const detalle = porId.get(id);
      if (!detalle) throw new Error('El recibo no pertenece a los pendientes del período.');
      if (vistos.has(id)) throw new Error('El recibo está repetido.');
      vistos.add(id);
      const persona = personas[detalle.escolta_id];
      if (String(fila.getCell(2).value ?? '').trim() !== String(persona?.codigo ?? '').trim()) {
        throw new Error('El código de Personal no coincide con el recibo.');
      }
      const [sueldo, puntual, permanente, descuentos] = ENCABEZADOS.slice(3).map((nombre, i) => importe(fila.getCell(i + 4).value, nombre));
      const bonos = Math.round((puntual + permanente) * 100) / 100;
      if (bonos > 1_000_000_000) throw new Error('El total de bonos supera el máximo permitido.');
      const nota = (detalle.notas ?? '').replace(MARCA_BONO, '');
      const datos = { sueldo_base: sueldo, bonos, descuentos,
        notas: (permanente > 0 ? `[BONO_PERMANENTE:${permanente.toFixed(2)}] ` + nota : nota).trimEnd() || null };
      const neto = totalNomina({ ...detalle, ...datos });
      if (neto <= 0) throw new Error('El neto resultante debe ser mayor que cero.');
      cambios.push({ detalle, trabajador: nombreCompleto(persona), neto, datos });
    } catch (error) {
      errores.push(`Fila ${n}: ${error.message}`);
    }
  });
  if (!cambios.length && !errores.length) errores.push('El archivo no contiene recibos.');
  return { cambios, errores };
}

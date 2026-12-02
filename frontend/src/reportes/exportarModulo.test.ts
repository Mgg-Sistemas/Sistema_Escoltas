import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { datosExportables, exportarCSV, exportarExcel, exportarPDF } from './exportarModulo.ts';
import { definirAmbito } from './catalogoReportes.ts';
import { moldearReporte, preferenciasSeguras } from './reporteModuloMoldeable.ts';
import type { Ambito } from './reporteModuloMoldeable.ts';

const titulo = 'Prueba de exportación · Personal';
const a: Ambito = {
  id: 'evidencia', titulo, entidad: 'Nombre', fecha: 'Fecha', dimensiones: ['Equipo', 'Estado'], metricas: ['Monto'],
  columnas: ['Nombre', 'Equipo', 'Fecha', 'Monto', 'Estado', 'Nota'],
  filas: Array.from({ length: 65 }, (_, i) => [
    'Áñez Peña ' + String(i + 1).padStart(2, '0'),
    i % 3 === 0 ? 'LANCERO' : i % 3 === 1 ? 'KAIBIL' : 'PACHACUTE',
    '2026-12-01',
    i - 4,
    i === 64 ? 'Fuera del alcance' : 'Confirmado',
    i % 10 === 0 ? 'Observación de prueba con texto largo, tildes y eñes. Se comprueba el salto de línea y el orden sin cortar la información.' : null,
  ]),
};
const p = preferenciasSeguras(a, { columnas: ['Nombre', 'Fecha', 'Monto', 'Estado', 'Nota'], ordenar: 'Monto', direccion: 'desc' });
const modelo = moldearReporte(a, { desde: '2026-12-01', hasta: '2026-12-01', valores: { Estado: ['Confirmado'] } }, p);

test('PDF multipágina, XLSX y CSV exportan las mismas 64 filas ordenadas y el total', async () => {
  const [pdf, xlsx] = await Promise.all([exportarPDF(titulo, modelo, p), exportarExcel(titulo, modelo)]);
  const csv = exportarCSV(modelo);
  assert.equal(datosExportables(modelo).filas.length, 64);
  assert.ok(pdf.getNumberOfPages() >= 3);
  assert.match(pdf.output(), /^%PDF/);
  assert.equal(modelo.totales[2], 1760);

  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(xlsx);
  const datos = libro.getWorksheet('Datos')!;
  const resumen = libro.getWorksheet('Resumen')!;
  assert.equal(datos.views[0].state, 'frozen');
  assert.equal(resumen.views[0].state, 'frozen');
  assert.equal(datos.rowCount, 70);
  assert.equal(datos.views[0].ySplit, 5);
  assert.equal(datos.getCell('B1').value, 'SISTEMA ESCOLTAS · SEGURIDAD Y VIGILANCIA');
  assert.equal(datos.getCell('A5').font.color?.argb, 'FFFFFFFF');
  assert.deepEqual(datos.getCell('A5').fill, { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } });
  assert.equal(datos.getCell('A6').value, 'Áñez Peña 64');
  assert.equal(datos.getCell('C69').value, -4);
  assert.equal(datos.getCell('C70').value, 1760);
  assert.equal(datos.getCell('C70').font?.bold, true);
  assert.equal(datos.getCell('C70').font?.size, 11);
  assert.equal(resumen.getCell('B9').value, 'Estado: Confirmado');
  assert.equal(resumen.getCell('B8').value, 'Monto (Descendente)');
  assert.equal(resumen.getCell('B8').font?.size, 11);

  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.equal(csv.split('\r\n').length, 66);
  assert.match(csv.split('\r\n')[1], /"Áñez Peña 64";"2026-12-01";"59";"Confirmado"/);
  assert.match(csv.split('\r\n').at(-1)!, /;"1760";/);

  const carpeta = process.env.REPORT_EVIDENCE_DIR;
  if (carpeta) {
    await mkdir(carpeta, { recursive: true });
    await Promise.all([
      writeFile(join(carpeta, 'Personal-control.pdf'), Buffer.from(pdf.output('arraybuffer'))),
      writeFile(join(carpeta, 'Personal-control.xlsx'), Buffer.from(xlsx)),
      writeFile(join(carpeta, 'Personal-control.csv'), csv, 'utf8'),
    ]);
  }
});

test('modo agrupado y modo fichas generan PDF, Excel y CSV con totales idénticos y protección contra fórmulas CSV', async () => {
  const nomina = definirAmbito(
    'nomina',
    'Nómina de Escoltas · Evidencia',
    ['Personal', 'Período', 'Inicio del período', 'Estado', 'Neto USD', 'Sueldo base USD', 'Bonos USD', 'Horas extras USD', 'Deducciones USD'],
    [
      ['Áñez Peña, Brayan', '1ra Quincena Dic 2026', '2026-12-01', 'Pagado', 435.5, 350, 80, 25.5, 20],
      ['Rodríguez Muñoz, Jesús', '1ra Quincena Dic 2026', '2026-12-01', 'Pagado', 410, 350, 60, 10, 10],
      ['=SUM(A1:A2) Inyección', '1ra Quincena Dic 2026', '2026-12-01', 'Pendiente', 350, 350, 0, 0, 0],
    ],
  );
  const pAgrupado = preferenciasSeguras(nomina, { grupo: 'Estado', ordenar: 'Neto USD', direccion: 'desc', presentacion: 'tabla', orientacion: 'landscape' });
  const mAgrupado = moldearReporte(nomina, { desde: '2026-12-01', hasta: '2026-12-15', valores: {} }, pAgrupado);
  assert.equal(mAgrupado.totales[1], 3);
  assert.equal(mAgrupado.totales[3], 1195.5);

  const pFichas = preferenciasSeguras(nomina, { grupo: 'Detalle', presentacion: 'fichas', orientacion: 'portrait' });
  const mFichas = moldearReporte(nomina, { desde: '', hasta: '', valores: {} }, pFichas);

  const [pdfAgrupado, xlsxAgrupado, pdfFichas] = await Promise.all([
    exportarPDF('Nómina agrupada por estado', mAgrupado, pAgrupado),
    exportarExcel('Nómina agrupada por estado', mAgrupado),
    exportarPDF('Nómina detallada · Fichas', mFichas, pFichas),
  ]);
  const csvFichas = exportarCSV(mFichas);
  assert.match(pdfAgrupado.output(), /^%PDF/);
  assert.match(pdfFichas.output(), /^%PDF/);
  // Fórmula inyectada queda neutralizada con apóstrofe inicial en CSV
  assert.match(csvFichas, /"'=SUM\(A1:A2\) Inyección"/);
  assert.match(csvFichas.split('\r\n').at(-1)!, /"1195\.5"/);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsxAgrupado);
  const ws = wb.getWorksheet('Datos')!;
  assert.equal(ws.getCell('D8').value, 1195.5);
  assert.equal(ws.getCell('D8').numFmt, '#,##0.00');

  const carpeta = process.env.REPORT_EVIDENCE_DIR;
  if (carpeta) {
    await mkdir(carpeta, { recursive: true });
    await Promise.all([
      writeFile(join(carpeta, 'Nomina-agrupado.pdf'), Buffer.from(pdfAgrupado.output('arraybuffer'))),
      writeFile(join(carpeta, 'Nomina-agrupado.xlsx'), Buffer.from(xlsxAgrupado)),
      writeFile(join(carpeta, 'Nomina-fichas.pdf'), Buffer.from(pdfFichas.output('arraybuffer'))),
      writeFile(join(carpeta, 'Nomina-fichas.csv'), csvFichas, 'utf8'),
    ]);
  }
});

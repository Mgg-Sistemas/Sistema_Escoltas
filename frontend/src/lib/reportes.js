import { MARGEN_PDF, MARGENES_TABLA_PDF, anchoUtilPdf, pdfSafe, obtenerLogoDataUrl } from './pdfLogo.js';

const COLORES = {
  tinta: '#1e232b', gris: '#475569', naranja: '#cc5600',
  borde: '#d6dce5', claro: '#f5f7fa', resaltado: '#fff2dc',
};
const FECHA = new Intl.DateTimeFormat('es-VE', { dateStyle: 'short', timeZone: 'America/Caracas' });

function escribir(pdf, valor, x, y, { tamano = 10, color = COLORES.tinta, negrita = false, align = 'left' } = {}) {
  pdf.setFont('helvetica', negrita ? 'bold' : 'normal');
  pdf.setFontSize(tamano);
  pdf.setTextColor(color);
  pdf.text(Array.isArray(valor) ? valor : pdfSafe(valor), x, y, { align });
}

function medirTarjeta(pdf, [etiqueta, valor], ancho) {
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  const etiquetas = pdf.splitTextToSize(pdfSafe(etiqueta), ancho - 20);
  pdf.setFontSize(12);
  const valores = (Array.isArray(valor) ? valor : [valor])
    .flatMap((dato) => pdf.splitTextToSize(pdfSafe(dato) || '-', ancho - 20));
  return { etiquetas, valores };
}

function tarjetasResumen(pdf, tarjetas, ancho, y, altoPagina) {
  const margen = MARGEN_PDF;
  const espacio = 10;
  const maxColumnas = Math.min(3, tarjetas.length);
  const anchoCompacto = (ancho - (maxColumnas - 1) * espacio) / maxColumnas;
  const filas = [];
  let compactas = [];

  tarjetas.forEach((tarjeta, indice) => {
    const { etiquetas, valores } = medirTarjeta(pdf, tarjeta, anchoCompacto);
    const necesitaAncho = etiquetas.length > 2 || (!Array.isArray(tarjeta[1]) && valores.length > 2);
    if (necesitaAncho) {
      if (compactas.length) filas.push(compactas);
      filas.push([{ tarjeta, indice }]);
      compactas = [];
    } else {
      compactas.push({ tarjeta, indice });
      if (compactas.length === maxColumnas) {
        filas.push(compactas);
        compactas = [];
      }
    }
  });
  if (compactas.length) filas.push(compactas);

  for (const fila of filas) {
    const anchoTarjeta = (ancho - (fila.length - 1) * espacio) / fila.length;
    const medidas = fila.map(({ tarjeta }) => medirTarjeta(pdf, tarjeta, anchoTarjeta));
    const alto = Math.max(...medidas.map(({ etiquetas, valores }) => 22 + etiquetas.length * 10 + valores.length * 14));
    if (altoPagina && y + alto > altoPagina - MARGENES_TABLA_PDF.bottom) {
      pdf.addPage();
      y = margen;
    }
    medidas.forEach(({ etiquetas, valores }, columna) => {
      const izq = margen + columna * (anchoTarjeta + espacio);
      const destacada = fila[columna].indice === 0;
      pdf.setFillColor(destacada ? COLORES.resaltado : COLORES.claro);
      pdf.setDrawColor(destacada ? '#f4ce92' : COLORES.borde);
      pdf.roundedRect(izq, y, anchoTarjeta, alto, 6, 6, 'FD');
      escribir(pdf, etiquetas, izq + 10, y + 15, { tamano: 8, negrita: true, color: COLORES.gris });
      escribir(pdf, valores, izq + 10, y + 18 + etiquetas.length * 10, { tamano: 12, negrita: true,
        color: destacada ? COLORES.naranja : COLORES.tinta });
    });
    y += alto + espacio;
  }
  return y + 8;
}

export async function generarPdf({ titulo, columnas, filas = [], tarjetas = [], firmas = [], secciones = [],
  metadatos = [], totales, desglose = [], orientacion = 'auto', presentacion = 'tabla', columnasDerecha = [] }) {
  const [{ jsPDF }, { default: autoTable }, logo] = await Promise.all([
    import('jspdf'), import('jspdf-autotable'), obtenerLogoDataUrl(),
  ]);
  const pdf = new jsPDF({ unit: 'pt', format: 'letter', compress: true,
    orientation: orientacion === 'auto' ? (columnas.length > 6 ? 'landscape' : 'portrait') : orientacion });
  const ancho = pdf.internal.pageSize.getWidth();
  const alto = pdf.internal.pageSize.getHeight();
  const x = MARGEN_PDF;
  const util = anchoUtilPdf(ancho);
  const derecha = ancho - x;
  pdf.setProperties({ title: titulo, author: 'SISTEMA ESCOLTAS' });

  let textoX = x;
  if (logo) {
    try {
      pdf.addImage(logo, 'PNG', x, x, 46, 46, 'logo-escoltas');
      textoX += 58;
    } catch { /* El texto institucional se conserva si el logo falla. */ }
  }
  escribir(pdf, 'ESCOLTAS · SEGURIDAD Y VIGILANCIA', textoX, x + 13,
    { tamano: 10, color: COLORES.naranja, negrita: true });
  pdf.setFontSize(20);
  const tituloLineas = pdf.splitTextToSize(pdfSafe(titulo), derecha - textoX);
  escribir(pdf, tituloLineas, textoX, x + 36, { tamano: 20, negrita: true });
  const fechaY = x + 36 + tituloLineas.length * 13;
  escribir(pdf, 'Emitido ' + FECHA.format(new Date()), textoX, fechaY, { tamano: 8, color: COLORES.gris });
  pdf.setDrawColor(COLORES.naranja);
  pdf.setLineWidth(1.5);
  pdf.line(x, fechaY + 10, derecha, fechaY + 10);
  pdf.setLineWidth(0.7);

  let y = tarjetas.length ? tarjetasResumen(pdf, tarjetas, util, fechaY + 26, alto) : fechaY + 26;
  if (metadatos.length) {
    if (y > alto - MARGENES_TABLA_PDF.bottom - 50) {
      pdf.addPage();
      y = x;
    }
    autoTable(pdf, {
      startY: y, margin: MARGENES_TABLA_PDF,
      head: [['Parámetro del reporte', 'Detalle']],
      body: metadatos.map((fila) => fila.map(pdfSafe)),
      styles: { fontSize: 8.5, overflow: 'linebreak', cellPadding: 4, textColor: COLORES.tinta, lineColor: COLORES.borde, lineWidth: 0.4 },
      headStyles: { fillColor: COLORES.tinta, textColor: '#ffffff', fontStyle: 'bold' },
      alternateRowStyles: { fillColor: COLORES.claro },
      columnStyles: { 0: { cellWidth: 140, fontStyle: 'bold' } },
    });
    y = pdf.lastAutoTable.finalY + 14;
  }

  const estilosColumna = Object.fromEntries(
    (columnasDerecha ?? []).map((idx) => [idx, { halign: 'right' }]),
  );

  const dibujarTabla = (datos, inicio) => {
    if (inicio > alto - MARGENES_TABLA_PDF.bottom - 30) {
      pdf.addPage();
      inicio = x;
    }
    autoTable(pdf, {
      startY: inicio,
      margin: MARGENES_TABLA_PDF,
      head: [columnas.map(pdfSafe)],
      body: datos.map((fila) => fila.map(pdfSafe)),
      foot: totales ? [totales, ...desglose].map((fila) => fila.map(pdfSafe)) : undefined,
      showFoot: 'lastPage',
      showHead: 'everyPage',
      horizontalPageBreak: columnas.length > (ancho > alto ? 9 : 6),
      horizontalPageBreakBehaviour: 'afterAllRows',
      rowPageBreak: 'avoid',
      styles: { font: 'helvetica', fontSize: 9, cellPadding: 6, overflow: 'linebreak',
        textColor: COLORES.tinta, lineColor: COLORES.borde, lineWidth: 0.4 },
      headStyles: { fillColor: COLORES.tinta, textColor: '#ffffff', fontStyle: 'bold', halign: 'left' },
      footStyles: { fillColor: COLORES.tinta, textColor: '#ffffff', fontStyle: 'bold', halign: 'left' },
      alternateRowStyles: { fillColor: COLORES.claro },
      columnStyles: estilosColumna,
      didParseCell: (data) => {
        if ((data.section === 'head' || data.section === 'foot') && columnasDerecha?.includes(data.column.index)) {
          data.cell.styles.halign = 'right';
        }
      },
    });
    return pdf.lastAutoTable.finalY;
  };

  if (secciones.length) {
    for (const seccion of secciones) {
      pdf.setFontSize(11);
      const encabezado = pdf.splitTextToSize(pdfSafe(seccion.titulo), util - 24);
      pdf.setFontSize(9);
      const detalle = seccion.detalle ? pdf.splitTextToSize(pdfSafe(seccion.detalle), util - 24) : [];
      const altura = 13 + encabezado.length * 13 + detalle.length * 11;
      if (y + altura + 72 > alto - x) {
        pdf.addPage();
        y = x;
      }
      pdf.setFillColor(COLORES.claro);
      pdf.setDrawColor(COLORES.borde);
      pdf.roundedRect(x, y, util, altura, 6, 6, 'FD');
      pdf.setFillColor(COLORES.naranja);
      pdf.roundedRect(x, y, 3, altura, 1.5, 1.5, 'F');
      escribir(pdf, encabezado, x + 12, y + 14, { tamano: 11, negrita: true });
      if (detalle.length) escribir(pdf, detalle, x + 12, y + 14 + encabezado.length * 13, { tamano: 9, color: COLORES.gris });
      y = dibujarTabla(seccion.filas, y + altura + 7) + 16;
    }
  } else if (presentacion === 'fichas' && filas.length) {
    const bloques = filas.map((fila, indice) => ({
      titulo: 'Ficha ' + (indice + 1),
      pares: fila.map((valor, i) => [pdfSafe(columnas[i]), pdfSafe(valor) || '-']),
    }));
    if (totales) {
      const filasTotales = [totales, ...desglose].flatMap((fila) =>
        fila.map((valor, i) => [pdfSafe(columnas[i]), pdfSafe(valor)]).filter(([, v]) => v !== '' && v !== '-'),
      );
      if (filasTotales.length) {
        bloques.push({ titulo: 'Totales del reporte', pares: filasTotales });
      }
    }
    for (const bloque of bloques) {
      const altoEstimado = 26 + bloque.pares.length * 20;
      if (y > x && y + Math.min(altoEstimado, 120) > alto - MARGENES_TABLA_PDF.bottom) {
        pdf.addPage();
        y = x;
      }
      autoTable(pdf, {
        startY: y,
        margin: MARGENES_TABLA_PDF,
        head: [[{ content: bloque.titulo, colSpan: 2 }]],
        body: bloque.pares,
        showHead: 'everyPage',
        rowPageBreak: 'avoid',
        styles: { fontSize: 9, overflow: 'linebreak', cellPadding: 5, textColor: COLORES.tinta, lineColor: COLORES.borde, lineWidth: 0.4 },
        headStyles: { fillColor: COLORES.tinta, textColor: '#ffffff', fontStyle: 'bold' },
        alternateRowStyles: { fillColor: COLORES.claro },
        columnStyles: { 0: { cellWidth: 145, fontStyle: 'bold' } },
      });
      y = pdf.lastAutoTable.finalY + 10;
    }
  } else {
    y = dibujarTabla(filas, y);
  }

  if (firmas.length) {
    let firmaY = Math.max(alto - x - 50, y + 34);
    if (firmaY + 14 > alto - x - 20) {
      pdf.addPage();
      firmaY = alto - x - 50;
    }
    const anchoFirma = (util - (firmas.length - 1) * 24) / firmas.length;
    pdf.setDrawColor(COLORES.gris);
    firmas.forEach((firma, indice) => {
      const inicio = x + indice * (anchoFirma + 24) + anchoFirma * 0.15;
      const fin = inicio + anchoFirma * 0.7;
      pdf.line(inicio, firmaY, fin, firmaY);
      escribir(pdf, firma, (inicio + fin) / 2, firmaY + 14, { tamano: 9, color: COLORES.gris, align: 'center' });
    });
  }

  const paginas = pdf.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    pdf.setPage(i);
    pdf.setDrawColor(COLORES.borde);
    pdf.line(x, alto - x - 13, derecha, alto - x - 13);
    escribir(pdf, 'SISTEMA ESCOLTAS', x, alto - x, { tamano: 8, color: COLORES.gris });
    escribir(pdf, i + ' / ' + paginas, derecha, alto - x, { tamano: 8, color: COLORES.gris, align: 'right' });
  }

  return pdf;
}

export function generarCsv(columnas, filas, delimitador = ',') {
  const escapar = (valor) => {
    let texto = String(valor ?? '');
    if (typeof valor === 'string' && /^[\s\uFEFF]*[=+\-@]/u.test(texto)) texto = "'" + texto;
    return '"' + texto.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + [columnas, ...filas].map((fila) => fila.map(escapar).join(delimitador)).join('\r\n');
}

export async function generarExcel(columnas, filas) {
  const { default: ExcelJS } = await import('exceljs');
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Reporte', { views: [{ state: 'frozen', ySplit: 1 }] });
  hoja.columns = columnas.map((header) => ({ header, width: Math.max(17, Math.min(36, header.length + 6)) }));
  const cabecera = hoja.getRow(1);
  cabecera.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cabecera.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E232B' } };
  hoja.addRows(filas);
  hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnas.length } };
  return libro.xlsx.writeBuffer();
}

export function descargarArchivo(datos, mime, nombre) {
  const url = URL.createObjectURL(new Blob([datos], { type: mime }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

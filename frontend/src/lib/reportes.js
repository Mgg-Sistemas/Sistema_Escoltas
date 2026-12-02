/* ============================================================
   SISTEMA ESCOLTAS · Motor de PDFs y Exportación

   Formato institucional:
   - Membrete dual institucional: logo + datos corporativos a la izquierda
     y caja ejecutiva formal con barra superior naranja (#ff8a00, texto
     blanco) a la derecha con emisión, alcance y registros.
   - Píldora de alcance con fondo cálido (#faf6f0) cuando hay filtros/parámetros.
   - Tarjetas ejecutivas de KPIs con barra lateral naranja/azul/verde.
   - Tablas y fichas con cabecera naranja (#ff8a00, texto blanco negrita),
     filas alternas cálidas (#faf6f0), totales destacados y pie "Página X de Y".
   ============================================================ */
import { MARGEN_PDF, MARGENES_TABLA_PDF, anchoUtilPdf, limiteInferiorPdf, pdfSafe, obtenerLogoDataUrl } from './pdfLogo.js';

const NARANJA = [255, 138, 0];      // #ff8a00
const NARANJA_OSCURO = [217, 83, 30]; // #d9531e (borde / acento)
const TINTA = [30, 41, 59];         // #1e293b
const GRIS = [100, 116, 139];       // #64748b
const BORDE = [203, 213, 225];      // #cbd5e1
const FONDO_ALT = [250, 246, 240];  // #faf6f0 (crema suave)
const FONDO_TOTAL = [241, 245, 249]; // #f1f5f9
const ACENTOS_KPI = [
  NARANJA,
  [2, 132, 199],   // azul
  [22, 163, 74],   // verde
  [245, 158, 11],  // ámbar
  [100, 116, 139], // gris pizarra
];

const FECHA_HORA = new Intl.DateTimeFormat('es-VE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'America/Caracas',
});
const FECHA_EMISION = new Intl.DateTimeFormat('es-VE', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Caracas',
});

function medirTarjeta(pdf, [etiqueta, valor], ancho) {
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.2);
  const etiquetas = pdf.splitTextToSize(pdfSafe(String(etiqueta || '').toUpperCase()), ancho - 22);
  pdf.setFontSize(12);
  const valores = (Array.isArray(valor) ? valor : [valor])
    .flatMap((dato) => pdf.splitTextToSize(pdfSafe(dato) || '-', ancho - 22));
  return { etiquetas, valores };
}

function tarjetasResumen(pdf, tarjetas, ancho, y, altoPagina) {
  const margen = MARGEN_PDF;
  const espacio = 8;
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
    const alto = Math.max(...medidas.map(({ etiquetas, valores }) => 24 + etiquetas.length * 10 + valores.length * 15));
    if (altoPagina && y + alto > limiteInferiorPdf(altoPagina) - 10) {
      pdf.addPage();
      y = margen;
    }
    medidas.forEach(({ etiquetas, valores }, columna) => {
      const izq = margen + columna * (anchoTarjeta + espacio);
      const idxGlobal = fila[columna].indice;
      const acento = ACENTOS_KPI[idxGlobal % ACENTOS_KPI.length];

      // Tarjeta blanca con borde fino y barra vertical izquierda
      pdf.setFillColor(255, 255, 255);
      pdf.setDrawColor(...BORDE);
      pdf.setLineWidth(0.6);
      pdf.roundedRect(izq, y, anchoTarjeta, alto, 4, 4, 'FD');

      pdf.setFillColor(...acento);
      pdf.rect(izq, y + 1, 3.5, alto - 2, 'F');

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.2);
      pdf.setTextColor(...GRIS);
      pdf.text(etiquetas, izq + 10, y + 13);

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(12);
      pdf.setTextColor(...(idxGlobal === 0 ? NARANJA_OSCURO : TINTA));
      pdf.text(valores, izq + 10, y + 17 + etiquetas.length * 10);
    });
    y += alto + espacio;
  }
  return y + 6;
}

export async function generarPdf({
  titulo,
  columnas,
  filas = [],
  tarjetas = [],
  firmas = [],
  secciones = [],
  metadatos = [],
  totales,
  desglose = [],
  orientacion = 'auto',
  presentacion = 'tabla',
  columnasDerecha = [],
}) {
  const emision = new Date();
  const metadatosPdf = metadatos.map(([clave, valor]) => [
    clave, clave === 'Período' && valor === 'Sin inicio a Sin fin' ? FECHA_EMISION.format(emision) : valor,
  ]);
  const [{ jsPDF }, { default: autoTable }, logo] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    obtenerLogoDataUrl().catch(() => null),
  ]);

  const pdf = new jsPDF({
    unit: 'pt',
    format: 'letter',
    compress: true,
    orientation: orientacion === 'auto' ? (presentacion !== 'fichas' && columnas.length > 6 ? 'landscape' : 'portrait') : orientacion,
  });

  const ancho = pdf.internal.pageSize.getWidth();
  const alto = pdf.internal.pageSize.getHeight();
  const x = MARGEN_PDF;
  const util = anchoUtilPdf(ancho);
  const derecha = ancho - x;
  pdf.setProperties({ title: titulo, author: 'SISTEMA ESCOLTAS' });

  // ── 1. MEMBRETE DUAL INSTITUCIONAL ──
  const cajaLogo = 46;
  let y = x;
  if (logo) {
    try {
      pdf.addImage(logo, 'PNG', x, y, cajaLogo, cajaLogo, 'logo-escoltas');
    } catch { /* Logo opcional */ }
  }
  const textoX = logo ? x + cajaLogo + 12 : x;

  // Caja ejecutiva formal a la derecha (barra superior naranja #ff8a00 con texto blanco)
  const boxW = Math.min(220, Math.max(175, util * 0.36));
  const boxH = 52;
  const bx = derecha - boxW;

  pdf.setFillColor(255, 255, 255);
  pdf.setDrawColor(...BORDE);
  pdf.setLineWidth(0.6);
  pdf.roundedRect(bx, y, boxW, boxH, 4, 4, 'FD');

  const barH = 15;
  pdf.setFillColor(...NARANJA);
  pdf.roundedRect(bx, y, boxW, barH, 4, 4, 'F');
  pdf.rect(bx, y + barH - 4, boxW, 4, 'F');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.5);
  pdf.setTextColor(255, 255, 255);
  pdf.text('REPORTE EJECUTIVO', bx + boxW / 2, y + 10.5, { align: 'center' });

  // Extraer período / agrupación de metadatos para la caja derecha
  const buscarMeta = (clave) => metadatosPdf.find(([k]) => String(k).toLowerCase().includes(clave))?.[1];
  const periodoVal = pdfSafe(buscarMeta('per') || 'General');
  const agrupVal = pdfSafe(buscarMeta('agrup') || 'Detalle');
  const totalRegs = secciones.length
    ? secciones.reduce((acc, s) => acc + (s.filas?.length || 0), 0)
    : filas.length;

  const escribirLineaCaja = (etiqueta, valor, dy) => {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(6.6);
    pdf.setTextColor(...GRIS);
    pdf.text(etiqueta, bx + 7, y + dy);
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(...TINTA);
    let txt = pdfSafe(valor);
    const maxW = boxW - 58;
    while (pdf.getTextWidth(txt) > maxW && txt.length > 4) txt = txt.slice(0, -1);
    if (txt !== pdfSafe(valor)) txt += '...';
    pdf.text(txt, bx + 53, y + dy);
  };

  escribirLineaCaja('EMITIDO:', FECHA_HORA.format(emision), 24);
  escribirLineaCaja('PERÍODO:', periodoVal, 34.5);
  escribirLineaCaja('REGISTROS:', `${totalRegs} filas · ${agrupVal}`, 45);

  // Lado izquierdo: identidad institucional + título del reporte
  const anchoIzq = Math.max(120, bx - textoX - 10);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.2);
  pdf.setTextColor(...NARANJA_OSCURO);
  pdf.text(pdfSafe('SISTEMA ESCOLTAS · SEGURIDAD Y VIGILANCIA'), textoX, y + 10);

  pdf.setFont('helvetica', 'bold');
  let titleSize = 15;
  pdf.setFontSize(titleSize);
  let tituloLineas = pdf.splitTextToSize(pdfSafe(titulo), anchoIzq);
  while (tituloLineas.length > 2 && titleSize > 10.5) {
    titleSize -= 1;
    pdf.setFontSize(titleSize);
    tituloLineas = pdf.splitTextToSize(pdfSafe(titulo), anchoIzq);
  }
  pdf.setTextColor(...TINTA);
  pdf.text(tituloLineas, textoX, y + 25);

  const subY = y + 25 + (tituloLineas.length - 1) * (titleSize + 2) + 12;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.4);
  pdf.setTextColor(...GRIS);
  const subLineas = pdf.splitTextToSize(pdfSafe('CONTROL OPERATIVO'), anchoIzq);
  pdf.text(subLineas, textoX, subY);

  y = Math.max(y + cajaLogo, y + boxH, subY + subLineas.length * 9.5) + 8;

  // Línea naranja divisoria corporativa
  pdf.setDrawColor(...NARANJA);
  pdf.setLineWidth(1.5);
  pdf.line(x, y, derecha, y);
  pdf.setLineWidth(0.6);
  y += 10;

  // ── 2. PÍLDORA DE ALCANCE / METADATOS ──
  if (metadatosPdf.length) {
    const partesAlcance = metadatosPdf.map(([k, v]) => `${pdfSafe(k)}: ${pdfSafe(v)}`);
    const textoAlcance = partesAlcance.join('  ·  ');
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.4);
    const lineasAlcance = pdf.splitTextToSize(textoAlcance, util - 64);
    const pillH = Math.max(18, 9 + lineasAlcance.length * 9.5);

    pdf.setFillColor(...FONDO_ALT);
    pdf.setDrawColor(...BORDE);
    pdf.setLineWidth(0.5);
    pdf.roundedRect(x, y, util, pillH, 4, 4, 'FD');

    pdf.setFillColor(...NARANJA);
    pdf.rect(x, y + 1, 3, pillH - 2, 'F');

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.2);
    pdf.setTextColor(...NARANJA_OSCURO);
    pdf.text('ALCANCE:', x + 9, y + 11.5);

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.4);
    pdf.setTextColor(...TINTA);
    pdf.text(lineasAlcance, x + 54, y + 11.5);

    y += pillH + 10;
  }

  // ── 3. TARJETAS EJECUTIVAS DE KPIs ──
  if (tarjetas.length) {
    y = tarjetasResumen(pdf, tarjetas, util, y, alto);
  }

  // ── 4. TABLA PRINCIPAL / SECCIONES / FICHAS ──
  const estilosColumna = Object.fromEntries(
    (columnasDerecha ?? []).map((idx) => [idx, { halign: 'right' }]),
  );

  const dibujarTabla = (datos, inicio) => {
    if (inicio > limiteInferiorPdf(alto) - 34) {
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
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: columnas.length > 7 ? 7.5 : 8.5,
        cellPadding: columnas.length > 7 ? 3.5 : 5,
        overflow: 'linebreak',
        textColor: TINTA,
        lineColor: BORDE,
        lineWidth: 0.4,
        valign: 'middle',
      },
      headStyles: {
        fillColor: NARANJA,
        textColor: [255, 255, 255],
        fontSize: columnas.length > 7 ? 7.5 : 8.5,
        fontStyle: 'bold',
        halign: 'left',
        lineColor: NARANJA_OSCURO,
        lineWidth: 0.5,
      },
      footStyles: {
        fillColor: FONDO_TOTAL,
        textColor: TINTA,
        fontStyle: 'bold',
        halign: 'left',
        lineColor: [148, 163, 184],
        lineWidth: 0.6,
      },
      alternateRowStyles: { fillColor: FONDO_ALT },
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
      pdf.setFontSize(10.5);
      const encabezado = pdf.splitTextToSize(pdfSafe(seccion.titulo), util - 24);
      pdf.setFontSize(8.5);
      const detalle = seccion.detalle ? pdf.splitTextToSize(pdfSafe(seccion.detalle), util - 24) : [];
      const altura = 14 + encabezado.length * 12 + detalle.length * 10.5;
      if (y + altura + 68 > limiteInferiorPdf(alto)) {
        pdf.addPage();
        y = x;
      }
      pdf.setFillColor(...FONDO_ALT);
      pdf.setDrawColor(...BORDE);
      pdf.roundedRect(x, y, util, altura, 4, 4, 'FD');
      pdf.setFillColor(...NARANJA);
      pdf.rect(x, y + 1, 3.5, altura - 2, 'F');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10.5);
      pdf.setTextColor(...TINTA);
      pdf.text(encabezado, x + 12, y + 14);
      if (detalle.length) {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8.5);
        pdf.setTextColor(...GRIS);
        pdf.text(detalle, x + 12, y + 14 + encabezado.length * 12);
      }
      y = dibujarTabla(seccion.filas, y + altura + 6) + 14;
    }
  } else if (presentacion === 'fichas' && filas.length) {
    const indiceNombre = columnas.findIndex((columna) => /^(nombre|personal|trabajador|chofer|grupo)$/i.test(columna));
    const indiceEstado = columnas.findIndex((columna) => /^estado$/i.test(columna));
    const bloques = filas.map((fila, indice) => ({
      titulo: pdfSafe(fila[indiceNombre]) || `Registro ${indice + 1}`,
      estado: pdfSafe(fila[indiceEstado]),
      pares: fila.flatMap((valor, i) => i === indiceNombre || i === indiceEstado && valor
        ? [] : [[pdfSafe(columnas[i]), pdfSafe(valor) || '-']]),
    }));
    if (totales) {
      const filasTotales = [totales, ...desglose].flatMap((fila) =>
        fila.map((valor, i) => [pdfSafe(columnas[i]), pdfSafe(valor)]).filter(([, v]) => v !== '' && v !== '-' && v !== 'TOTAL'),
      );
      if (filasTotales.length) {
        bloques.push({ titulo: 'Totales del reporte', pares: filasTotales });
      }
    }
    for (const bloque of bloques) {
      const cuerpo = [];
      let pendiente;
      const anchoCompleto = (etiqueta, valor) => [etiqueta, { content: valor, colSpan: 3 }];
      for (const par of bloque.pares) {
        const [etiqueta, valor] = par;
        if (valor.length > 54 || /^(dirección|motivo|notas|observaciones|referencia)/i.test(etiqueta)) {
          if (pendiente) cuerpo.push(anchoCompleto(...pendiente));
          cuerpo.push(anchoCompleto(etiqueta, valor));
          pendiente = undefined;
        } else if (pendiente) {
          cuerpo.push([...pendiente, ...par]);
          pendiente = undefined;
        } else {
          pendiente = par;
        }
      }
      if (pendiente) cuerpo.push(anchoCompleto(...pendiente));

      const cabecera = bloque.estado
        ? [{ content: bloque.titulo, colSpan: 3 }, { content: bloque.estado.toUpperCase(), styles: { halign: 'right', textColor: [252, 188, 115] } }]
        : [{ content: bloque.titulo, colSpan: 4 }];
      autoTable(pdf, {
        startY: y,
        margin: MARGENES_TABLA_PDF,
        head: [cabecera],
        body: cuerpo,
        showHead: 'everyPage',
        pageBreak: 'avoid',
        rowPageBreak: 'avoid',
        theme: 'grid',
        styles: {
          fontSize: 8.5,
          overflow: 'linebreak',
          cellPadding: 5,
          textColor: TINTA,
          lineColor: BORDE,
          lineWidth: 0.4,
        },
        headStyles: { fillColor: TINTA, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 10 },
        alternateRowStyles: { fillColor: FONDO_ALT },
        columnStyles: {
          0: { cellWidth: util * 0.20, fontStyle: 'bold' },
          1: { cellWidth: util * 0.30 },
          2: { cellWidth: util * 0.20, fontStyle: 'bold' },
          3: { cellWidth: util * 0.30 },
        },
      });
      y = pdf.lastAutoTable.finalY + 9;
    }
  } else {
    y = dibujarTabla(filas, y);
  }

  // ── 5. BLOQUE DE FIRMAS (Opcional) ──
  if (firmas.length) {
    const alturaEtiquetas = firmas.some((firma) => firma?.cargo) ? 28 : 14;
    let firmaY = Math.max(alto - x - 50, y + 34);
    if (firmaY + alturaEtiquetas > alto - x - 20) {
      pdf.addPage();
      firmaY = alto - x - 50;
    }
    const anchoFirma = (util - (firmas.length - 1) * 24) / firmas.length;
    pdf.setDrawColor(...GRIS);
    pdf.setLineWidth(0.6);
    firmas.forEach((firma, indice) => {
      const inicio = x + indice * (anchoFirma + 24) + anchoFirma * 0.15;
      const fin = inicio + anchoFirma * 0.7;
      if (firma?.imagen) {
        const imagen = pdf.getImageProperties(firma.imagen);
        const escala = Math.min((fin - inicio) / imagen.width, 26 / imagen.height);
        const anchoImagen = imagen.width * escala;
        const altoImagen = imagen.height * escala;
        pdf.addImage(firma.imagen, imagen.fileType,
          (inicio + fin - anchoImagen) / 2, firmaY - altoImagen - 4, anchoImagen, altoImagen);
      }
      pdf.line(inicio, firmaY, fin, firmaY);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(...GRIS);
      const centro = (inicio + fin) / 2;
      const texto = pdfSafe(firma?.texto ?? firma);
      const anchoTexto = pdf.getTextWidth(texto);
      if (anchoTexto > anchoFirma) pdf.setFontSize(8.5 * anchoFirma / anchoTexto);
      pdf.text(texto, centro, firmaY + 13, { align: 'center' });
      if (firma?.cargo) {
        pdf.setFontSize(8.5);
        pdf.text(pdfSafe(firma.cargo), centro, firmaY + 25, { align: 'center' });
      }
    });
  }

  // ── 6. PIE DE PÁGINA FORMAL ──
  const paginas = pdf.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    pdf.setPage(i);
    pdf.setDrawColor(...BORDE);
    pdf.setLineWidth(0.4);
    pdf.line(x, alto - 26, derecha, alto - 26);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(...GRIS);
    pdf.text('SISTEMA ESCOLTAS · SEGURIDAD Y VIGILANCIA', x, alto - 15);
    pdf.text(`Página ${i} de ${paginas}`, derecha, alto - 15, { align: 'right' });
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
  cabecera.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF8A00' } };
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

import { MARGEN_PDF, obtenerLogoDataUrl, pdfSafe } from './pdfLogo.js';

const TINTA = '#1e232b';
const GRIS = '#475569';
const NARANJA = '#cc5600';
const BORDE = '#d6dce5';

function textoAcotado(pdf, texto, ancho, maxLineas) {
  const limpio = pdfSafe(texto) || '-';
  const lineas = pdf.splitTextToSize(limpio, ancho);
  if (lineas.length <= maxLineas) return lineas;
  const visibles = lineas.slice(0, maxLineas);
  let ultima = visibles.at(-1);
  while (ultima && pdf.getTextWidth(ultima + '...') > ancho) ultima = ultima.slice(0, -1);
  visibles[maxLineas - 1] = ultima.trimEnd() + '...';
  return visibles;
}

export async function generarRecibosNomina(recibos) {
  if (!recibos.length) throw new Error('El periodo no tiene recibos.');
  const [{ jsPDF }, logo] = await Promise.all([import('jspdf'), obtenerLogoDataUrl()]);
  const pdf = new jsPDF({ unit: 'pt', format: 'letter', compress: true });
  pdf.setProperties({ title: 'Recibos de nómina', author: 'SISTEMA ESCOLTAS' });
  const ancho = pdf.internal.pageSize.getWidth();
  const alto = pdf.internal.pageSize.getHeight();
  const x = MARGEN_PDF;
  const contenido = ancho - 2 * x;
  const derecha = ancho - x;
  const emision = new Intl.DateTimeFormat('es-VE', { dateStyle: 'short', timeZone: 'America/Caracas' }).format(new Date());

  function texto(valor, posX, y, tamano = 10, color = TINTA, negrita = false, align = 'left') {
    pdf.setFont('helvetica', negrita ? 'bold' : 'normal');
    pdf.setFontSize(tamano);
    pdf.setTextColor(color);
    pdf.text(Array.isArray(valor) ? valor : pdfSafe(valor), posX, y, { align });
  }

  for (const [indice, recibo] of recibos.entries()) {
    if (indice) pdf.addPage();
    const y = MARGEN_PDF;
    let inicioTitulo = x;
    if (logo) {
      try {
        pdf.addImage(logo, 'PNG', x, y, 46, 46, 'logo-escoltas');
        inicioTitulo += 58;
      } catch { /* Se conserva el encabezado de texto si el logo no está disponible. */ }
    }
    texto('ESCOLTAS · SEGURIDAD Y VIGILANCIA', inicioTitulo, y + 13, 10, NARANJA, true);
    texto('Recibo de nómina', inicioTitulo, y + 36, 20, TINTA, true);
    texto('Emitido ' + emision, derecha, y + 36, 9, GRIS, false, 'right');
    pdf.setDrawColor(NARANJA);
    pdf.setLineWidth(1.5);
    pdf.line(x, y + 54, derecha, y + 54);
    pdf.setLineWidth(0.7);

    const fichaY = y + 72;
    pdf.setFillColor('#f5f7fa');
    pdf.setDrawColor(BORDE);
    pdf.roundedRect(x, fichaY, contenido, 78, 7, 7, 'FD');
    const mitad = contenido / 2;
    const ficha = [
      ['Trabajador', recibo.nombre, x + 12, fichaY + 16],
      ['Cédula / Código', [recibo.cedula, recibo.codigo].filter(Boolean).join(' · '), x + mitad + 12, fichaY + 16],
      ['Cargo', recibo.cargo, x + 12, fichaY + 51],
      ['Estado', recibo.estado, x + mitad + 12, fichaY + 51],
    ];
    for (const [etiqueta, valor, campoX, campoY] of ficha) {
      texto(etiqueta, campoX, campoY, 8, GRIS, true);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      texto(textoAcotado(pdf, valor, mitad - 26, etiqueta === 'Trabajador' || etiqueta === 'Cargo' ? 2 : 1), campoX, campoY + 13, 10, TINTA, true);
    }

    const periodoY = fichaY + 97;
    texto('PERIODO DE NÓMINA', x, periodoY, 9, NARANJA, true);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    const periodo = textoAcotado(pdf, recibo.periodo, contenido, 3);
    texto(periodo, x, periodoY + 16, 11, TINTA, true);
    const conceptosY = periodoY + 24 + periodo.length * 13;

    pdf.setFillColor(TINTA);
    pdf.rect(x, conceptosY, contenido, 25, 'F');
    texto('Concepto', x + 11, conceptosY + 16, 10, '#ffffff', true);
    texto('Monto (USD)', derecha - 11, conceptosY + 16, 10, '#ffffff', true, 'right');
    let filaY = conceptosY + 25;
    for (const [ix, [concepto, monto]] of recibo.conceptos.entries()) {
      pdf.setFillColor(ix % 2 ? '#ffffff' : '#f5f7fa');
      pdf.setDrawColor(BORDE);
      pdf.rect(x, filaY, contenido, 24, 'FD');
      texto(concepto, x + 11, filaY + 15);
      texto(monto, derecha - 11, filaY + 15, 10, TINTA, false, 'right');
      filaY += 24;
    }

    const netoY = filaY + 14;
    pdf.setFillColor('#fff2dc');
    pdf.setDrawColor('#f4ce92');
    pdf.roundedRect(x, netoY, contenido, 38, 6, 6, 'FD');
    texto('NETO DE NÓMINA', x + 12, netoY + 24, 10, NARANJA, true);
    texto(recibo.neto, derecha - 12, netoY + 24, 15, NARANJA, true, 'right');

    const centro = ancho / 2;
    const firmaY = alto - y - 46;
    pdf.setDrawColor(GRIS);
    pdf.line(centro - 85, firmaY, centro + 85, firmaY);
    texto('Firma del trabajador', centro, firmaY + 14, 9, GRIS, true, 'center');

    pdf.setDrawColor(BORDE);
    pdf.line(x, alto - y - 17, derecha, alto - y - 17);
    texto(recibo.pagado ? 'Recibo de nómina' : 'Detalle de nómina pendiente de pago', x, alto - y, 8, GRIS);
    texto(`${indice + 1} / ${recibos.length}`, derecha, alto - y, 8, GRIS, false, 'right');
  }
  return pdf;
}

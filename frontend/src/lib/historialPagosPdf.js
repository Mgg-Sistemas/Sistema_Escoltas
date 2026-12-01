/* ============================================================
   SISTEMA ESCOLTAS · Historial de Pagos al Trabajador (PDF MGG/GT)
   ============================================================ */
import { MARGEN_PDF, MARGENES_TABLA_PDF, anchoUtilPdf, limiteInferiorPdf, obtenerLogoDataUrl, pdfSafe } from './pdfLogo.js';
import { decodificarMetaPago, fmtBsPago, fmtUsdPago } from './pagoMeta.js';
import { estadoLabel } from './constants.js';

const NARANJA = [217, 83, 30];
const VERDE = [22, 163, 74];
const AZUL = [2, 132, 199];
const AMBER = [245, 158, 11];
const TINTA = [15, 23, 42];
const GRIS = [100, 116, 139];
const BORDE = [226, 232, 240];
const FONDO_BANNER = [254, 252, 248];
const FONDO_ALT = [250, 246, 240];

function fmtFecha(valor) {
  if (!valor) return '—';
  const s = String(valor).trim().slice(0, 10);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
}

function cajasMetricas(doc, W, M, y, cajas) {
  const gap = 6;
  const ancho = (anchoUtilPdf(W) - (cajas.length - 1) * gap) / cajas.length;
  const alto = 42;

  cajas.forEach((c, i) => {
    const x = M + i * (ancho + gap);
    doc.setDrawColor(...BORDE);
    doc.setLineWidth(0.6);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, ancho, alto, 3, 3, 'FD');

    doc.setFillColor(...c.topColor);
    doc.rect(x + 2, y, ancho - 4, 2.5, 'F');

    doc.setFont('helvetica', 'bold');
    let lblSz = 6.5;
    doc.setFontSize(lblSz);
    const lblTxt = pdfSafe(c.label);
    while (doc.getTextWidth(lblTxt) > ancho - 6 && lblSz > 5) {
      lblSz -= 0.3;
      doc.setFontSize(lblSz);
    }
    doc.setTextColor(...GRIS);
    doc.text(lblTxt, x + ancho / 2, y + 13, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    let sz = 10.5;
    doc.setFontSize(sz);
    const valTxt = pdfSafe(c.valor);
    while (doc.getTextWidth(valTxt) > ancho - 8 && sz > 7) {
      sz -= 0.4;
      doc.setFontSize(sz);
    }
    doc.setTextColor(...c.valColor);
    doc.text(valTxt, x + ancho / 2, y + 31, { align: 'center' });
  });

  return y + alto + 10;
}

export async function generarHistorialPagosPdf({ pagos = [], trabajador = null, periodosPorId = {}, escoltasPorId = {}, rango = null }) {
  if (!pagos.length) throw new Error('No hay pagos registrados para generar el PDF.');

  const [{ jsPDF }, { default: autoTable }, logo] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    obtenerLogoDataUrl().catch(() => null),
  ]);

  const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'portrait', compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = MARGEN_PDF;
  const util = anchoUtilPdf(W);

  const esIndividual = Boolean(trabajador);
  const titulo = esIndividual ? 'HISTORIAL DE PAGOS · TRABAJADOR' : 'HISTORIAL DE PAGOS · CONSOLIDADO';
  const nombreTrab = trabajador
    ? [trabajador.nombres, trabajador.apellidos].filter(Boolean).join(' ').trim() || 'Trabajador'
    : 'Todos los trabajadores';
  const emision = fmtFecha(new Date().toISOString());
  const rangoTxt = rango?.desde || rango?.hasta
    ? `${rango.desde ? fmtFecha(rango.desde) : 'Inicio'} al ${rango.hasta ? fmtFecha(rango.hasta) : 'Hoy'}`
    : 'Todo el historial';

  doc.setProperties({ title: titulo, author: 'SISTEMA ESCOLTAS' });

  // Encabezado estilo MGG
  let y = M;
  if (logo) {
    try { doc.addImage(logo, 'PNG', M, y - 2, 42, 42, 'logo-escoltas'); } catch { /* opcional */ }
  }
  const anchoCentro = Math.max(200, W - (M + 50) * 2);

  doc.setTextColor(...NARANJA);
  doc.setFont('helvetica', 'bold');
  let tSize = 13.5;
  doc.setFontSize(tSize);
  const titSafe = pdfSafe(titulo);
  while (doc.getTextWidth(titSafe) > anchoCentro && tSize > 10) {
    tSize -= 0.5;
    doc.setFontSize(tSize);
  }
  doc.text(titSafe, W / 2, y + 12, { align: 'center' });

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const subLineas = doc.splitTextToSize(pdfSafe('ESCOLTAS · SEGURIDAD Y VIGILANCIA · ALIANZA MGG / GOLDEN LION 1127'), anchoCentro);
  doc.text(subLineas, W / 2, y + 24, { align: 'center' });

  const yLinea3 = y + 24 + subLineas.length * 10;
  doc.setFontSize(7.4);
  doc.setTextColor(...GRIS);
  const l3Wrap = doc.splitTextToSize(pdfSafe(`${nombreTrab} · Período: ${rangoTxt} · Emitido el ${emision}`), anchoCentro);
  doc.text(l3Wrap, W / 2, yLinea3, { align: 'center' });

  const yDiv = Math.max(y + 43, yLinea3 + l3Wrap.length * 9 + 2);
  doc.setDrawColor(...BORDE);
  doc.setLineWidth(0.6);
  doc.line(M, yDiv, W - M, yDiv);
  y = yDiv + 9;

  // Cálculos KPI reales
  let totalUsdEq = 0;
  let totalSoloUsd = 0;
  let totalSoloBs = 0;
  const periodosSet = new Set();

  const filasEnriquecidas = [...pagos]
    .sort((a, b) => String(b.fecha_pago || '').localeCompare(String(a.fecha_pago || '')))
    .map((p) => {
      const meta = decodificarMetaPago(p);
      const activo = p.estado !== 'anulado';
      if (activo) {
        totalUsdEq += meta.montoUsd;
        if (meta.moneda === 'BS') totalSoloBs += meta.montoBs ?? 0;
        else totalSoloUsd += meta.montoUsd;
      }
      if (p.periodo_id) periodosSet.add(p.periodo_id);
      const esc = escoltasPorId[p.escolta_id];
      const per = periodosPorId[p.periodo_id];
      return { p, meta, esc, per };
    });

  totalUsdEq = Math.round(totalUsdEq * 100) / 100;
  totalSoloUsd = Math.round(totalSoloUsd * 100) / 100;
  totalSoloBs = Math.round(totalSoloBs * 100) / 100;

  y = cajasMetricas(doc, W, M, y, [
    { label: 'TOTAL PAGADO (EQ. USD)', valor: fmtUsdPago(totalUsdEq), topColor: VERDE, valColor: VERDE },
    { label: 'PAGOS EN $ USD', valor: fmtUsdPago(totalSoloUsd), topColor: NARANJA, valColor: TINTA },
    { label: 'PAGOS EN Bs', valor: fmtBsPago(totalSoloBs), topColor: AZUL, valColor: TINTA },
    { label: 'OPERACIONES', valor: String(pagos.length), topColor: AMBER, valColor: TINTA },
    { label: 'PERÍODOS', valor: String(periodosSet.size || 1), topColor: GRIS, valColor: TINTA },
  ]);

  // Banner del trabajador si es individual
  if (esIndividual) {
    const altoBanner = 34;
    doc.setDrawColor(...BORDE);
    doc.setFillColor(...FONDO_BANNER);
    doc.roundedRect(M, y, util, altoBanner, 3, 3, 'FD');
    doc.setFillColor(...NARANJA);
    doc.rect(M, y, 4, altoBanner, 'F');

    const totTxt = pdfSafe(`Total percibido: ${fmtUsdPago(totalUsdEq)}`);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    const totW = doc.getTextWidth(totTxt);
    doc.setTextColor(...VERDE);
    doc.text(totTxt, W - M - 8, y + 13, { align: 'right' });

    const maxNomW = Math.max(120, util - 28 - totW);
    let nomTxt = pdfSafe(nombreTrab.toUpperCase());
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    while (doc.getTextWidth(nomTxt) > maxNomW && nomTxt.length > 6) nomTxt = nomTxt.slice(0, -1);
    if (nomTxt !== pdfSafe(nombreTrab.toUpperCase())) nomTxt = nomTxt.trimEnd() + '…';
    doc.setTextColor(...TINTA);
    doc.text(nomTxt, M + 10, y + 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...GRIS);
    const datos = [
      trabajador.codigo ? `Código ${trabajador.codigo}` : '',
      trabajador.cedula ? `C.I.: ${trabajador.cedula}` : '',
      trabajador.telefono ? `Tel: ${trabajador.telefono}` : '',
    ].filter(Boolean).join(' · ');
    let datosTxt = pdfSafe(datos || 'Personal operativo');
    while (doc.getTextWidth(datosTxt) > util - 20 && datosTxt.length > 8) datosTxt = datosTxt.slice(0, -1);
    if (datosTxt !== pdfSafe(datos || 'Personal operativo')) datosTxt = datosTxt.trimEnd() + '…';
    doc.text(datosTxt, M + 10, y + 26);

    y += altoBanner + 10;
  }

  // Tabla principal
  const columnas = esIndividual
    ? ['FECHA', 'PERÍODO', 'TIPO / MONEDA', 'MÉTODO Y REF.', 'MONTO Bs', 'MONTO USD', 'ESTADO']
    : ['FECHA', 'TRABAJADOR', 'PERÍODO', 'TIPO / MONEDA', 'MÉTODO Y REF.', 'MONTO Bs', 'MONTO USD', 'ESTADO'];

  const body = filasEnriquecidas.map(({ p, meta, esc, per }) => {
    const refTxt = [meta.metodoLabel, p.referencia].filter(Boolean).join(' · ');
    const monedaTxt = meta.moneda === 'BS'
      ? `Bolívares (Bs)${meta.tasa ? ` · Tasa ${meta.tasa}` : ''}`
      : 'Dólares ($ USD)';
    const bsCol = meta.moneda === 'BS' && meta.montoBs ? fmtBsPago(meta.montoBs) : '—';
    const usdCol = fmtUsdPago(meta.montoUsd);
    const estCol = estadoLabel(p.estado || 'registrado');
    if (esIndividual) {
      return [fmtFecha(p.fecha_pago), per?.nombre || 'Pago directo', monedaTxt, refTxt, bsCol, usdCol, estCol].map(pdfSafe);
    }
    const nombreEsc = esc ? `${esc.nombres} ${esc.apellidos}`.trim() : 'Personal';
    return [fmtFecha(p.fecha_pago), nombreEsc, per?.nombre || 'Pago directo', monedaTxt, refTxt, bsCol, usdCol, estCol].map(pdfSafe);
  });

  const foot = esIndividual
    ? [['', '', '', 'TOTALES', fmtBsPago(totalSoloBs), fmtUsdPago(totalUsdEq), ''].map(pdfSafe)]
    : [['', '', '', '', 'TOTALES', fmtBsPago(totalSoloBs), fmtUsdPago(totalUsdEq), ''].map(pdfSafe)];

  const colIdxBs = esIndividual ? 4 : 5;
  const colIdxUsd = esIndividual ? 5 : 6;

  autoTable(doc, {
    startY: y,
    head: [columnas.map(pdfSafe)],
    body,
    foot,
    showHead: 'everyPage',
    showFoot: 'lastPage',
    margin: MARGENES_TABLA_PDF,
    theme: 'grid',
    styles: { fontSize: 7.6, cellPadding: 4, lineColor: BORDE, lineWidth: 0.4, textColor: TINTA, valign: 'middle', overflow: 'linebreak' },
    headStyles: { fillColor: NARANJA, textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    footStyles: { fillColor: FONDO_BANNER, textColor: TINTA, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: FONDO_ALT },
    columnStyles: {
      0: { cellWidth: 56, halign: 'center' },
      [colIdxBs]: { halign: 'right', cellWidth: 66 },
      [colIdxUsd]: { halign: 'right', cellWidth: 62 },
      [columnas.length - 1]: { halign: 'center', cellWidth: 52 },
    },
    didParseCell: (data) => {
      if (data.section === 'foot' && (data.column.index === colIdxBs || data.column.index === colIdxUsd)) {
        data.cell.styles.halign = 'right';
      }
    },
  });

  const finalY = doc.lastAutoTable?.finalY ?? y;
  if (esIndividual) {
    const limite = limiteInferiorPdf(H);
    let fy = limite - 44;
    if (finalY > fy - 24) {
      doc.addPage();
      fy = limite - 44;
    }
    const colW = 190;
    doc.setDrawColor(150, 150, 150);
    doc.setLineWidth(0.6);
    doc.line(M, fy, M + colW, fy);
    doc.line(W - M - colW, fy, W - M, fy);
    doc.setFontSize(7.5);
    doc.setTextColor(...GRIS);
    doc.text('Firma del trabajador', M + colW / 2, fy + 12, { align: 'center' });
    doc.text('Por la empresa', W - M - colW / 2, fy + 12, { align: 'center' });
  }

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setDrawColor(...BORDE);
    doc.setLineWidth(0.4);
    doc.line(M, H - 26, W - M, H - 26);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...GRIS);
    doc.text('HISTORIAL DE PAGOS · SISTEMA ESCOLTAS', M, H - 15);
    doc.text(`Página ${i} de ${paginas}`, W - M, H - 15, { align: 'right' });
  }

  return doc;
}

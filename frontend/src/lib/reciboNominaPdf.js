/* ============================================================
   SISTEMA ESCOLTAS · Recibo de Pago de Nómina

   Formato del recibo:
   - Membrete institucional: logo (56 pt), razón social, subtítulo/RIF,
     código correlativo y fecha («Pagado el dd/mm/aaaa» o «Emitido el dd/mm/aaaa»)
     a la derecha, con línea divisoria naranja (#ff8a00, 1.5 pt).
   - Título y contenido según el estado de pago.
   - Cuadro de datos del trabajador en rejilla (Trabajador, Cédula, Cargo,
     Departamento/Equipo, Período, Días, Salario Quincenal y Salario Diario).
   - Tabla de conceptos con cabecera naranja (#ff8a00, texto blanco),
     columnas (#, CONCEPTO, DÍAS, DEVENGADO USD, DEDUCCIÓN USD) y pie
     con TOTALES y NETO A PAGAR.
   - Cláusula de conformidad justificada y firma única centrada del
     trabajador con su nombre debajo, nunca partida entre páginas.
   ============================================================ */
import { MARGEN_PDF, MARGENES_TABLA_PDF, anchoUtilPdf, limiteInferiorPdf, obtenerLogoDataUrl, pdfSafe } from './pdfLogo.js';

const NARANJA = [255, 138, 0];
const GRIS_PIE = [240, 240, 240];

function usd(valor) {
  const n = Number(valor) || 0;
  return '$ ' + n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatearFechaVe(valor) {
  if (!valor) return '';
  const s = String(valor).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return new Intl.DateTimeFormat('es-VE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'America/Caracas',
    }).format(d);
  }
  return s;
}

function hoyVeFecha() {
  return new Intl.DateTimeFormat('es-VE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'America/Caracas',
  }).format(new Date());
}

function textoPeriodoRecibo(recibo) {
  const desde = formatearFechaVe(recibo.fechaInicio);
  const hasta = formatearFechaVe(recibo.fechaFin);
  if (desde && hasta && desde !== hasta) return `${desde} al ${hasta}`;
  if (desde) return desde;
  return recibo.periodo || '—';
}

function codigoRecibo(recibo, idx) {
  if (recibo.codigoDocumento) return recibo.codigoDocumento;
  const anio =
    String(recibo.fechaInicio || recibo.periodo || '').match(/\b(20\d\d)\b/)?.[1] ||
    String(new Date().getFullYear());
  return `NOM-${anio}-${String(idx + 1).padStart(3, '0')}`;
}

function normalizarLineas(recibo) {
  // Si vienen valores numéricos explícitos, armamos el desglose oficial
  if (recibo.sueldoBase !== undefined || recibo.bonos !== undefined || recibo.horasExtras !== undefined || recibo.descuentos !== undefined) {
    const sueldoBase = Number(recibo.sueldoBase) || 0;
    const bonos = Number(recibo.bonos) || 0;
    const horasExtras = Number(recibo.horasExtras) || 0;
    const descuentos = Math.abs(Number(recibo.descuentos) || 0);
    const dias = recibo.diasTrabajados == null ? null : Number(recibo.diasTrabajados);
    const lineas = [
      { concepto: 'Días trabajados / Sueldo base', dias, devengado: sueldoBase, deduccion: 0 },
      { concepto: 'Bonos y primas', dias: null, devengado: bonos, deduccion: 0 },
      { concepto: 'Horas extras', dias: null, devengado: horasExtras, deduccion: 0 },
      { concepto: 'Deducciones y anticipos', dias: null, devengado: 0, deduccion: descuentos },
    ];
    const totalDevengado = Math.round((sueldoBase + bonos + horasExtras) * 100) / 100;
    const totalDeduccion = Math.round(descuentos * 100) / 100;
    const neto = recibo.netoNum !== undefined
      ? Math.round((Number(recibo.netoNum) || 0) * 100) / 100
      : Math.round((totalDevengado - totalDeduccion) * 100) / 100;
    return { lineas, totalDevengado, totalDeduccion, neto, sueldoBase, dias };
  }

  // Respaldo compatible si se pasa el arreglo heredado recibo.conceptos = [[nombre, textoMonto]]
  const parsearMonto = (texto) => {
    if (typeof texto === 'number') return texto;
    const limpio = String(texto ?? '0').replace(/[^0-9,.-]/g, '');
    const normal = limpio.includes(',') && limpio.includes('.')
      ? limpio.replace(/\./g, '').replace(',', '.')
      : limpio.replace(',', '.');
    return Number(normal) || 0;
  };
  let totalDevengado = 0;
  let totalDeduccion = 0;
  const lineas = (recibo.conceptos || []).map(([concepto, montoRaw], i) => {
    const val = parsearMonto(montoRaw);
    const esDeduccion = val < 0 || /deducc|descuent|anticipo|préstamo|prestamo/i.test(String(concepto));
    const absVal = Math.abs(val);
    if (esDeduccion) totalDeduccion += absVal;
    else totalDevengado += absVal;
    return {
      concepto: String(concepto || '-'),
      dias: i === 0 && recibo.diasTrabajados != null ? Number(recibo.diasTrabajados) : null,
      devengado: esDeduccion ? 0 : absVal,
      deduccion: esDeduccion ? absVal : 0,
    };
  });
  totalDevengado = Math.round(totalDevengado * 100) / 100;
  totalDeduccion = Math.round(totalDeduccion * 100) / 100;
  const neto = Math.round((totalDevengado - totalDeduccion) * 100) / 100;
  return {
    lineas,
    totalDevengado,
    totalDeduccion,
    neto,
    sueldoBase: lineas[0]?.devengado || 0,
    dias: recibo.diasTrabajados == null ? null : Number(recibo.diasTrabajados),
  };
}

export async function generarRecibosNomina(recibos) {
  if (!recibos?.length) throw new Error('El periodo no tiene recibos.');

  const [{ jsPDF }, { default: autoTable }, logo] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    obtenerLogoDataUrl().catch(() => null),
  ]);

  const doc = new jsPDF({ unit: 'pt', format: 'letter', compress: true });
  doc.setProperties({ title: 'Nómina de personal', author: 'SISTEMA ESCOLTAS' });

  const PAGE_W = doc.internal.pageSize.getWidth();
  const PAGE_H = doc.internal.pageSize.getHeight();
  const MARGIN = MARGEN_PDF;
  const ANCHO_UTIL = anchoUtilPdf(PAGE_W);
  const hoyTexto = hoyVeFecha();

  const finalY = (fallback) => doc.lastAutoTable?.finalY ?? fallback;

  recibos.forEach((recibo, idx) => {
    if (idx > 0) doc.addPage();
    let y = MARGIN;

    // 1. MEMBRETE (Logo 56pt + Razón social + Código y Fecha a la derecha)
    const LOGO = 56;
    if (logo) {
      try {
        doc.addImage(logo, 'PNG', MARGIN, y, LOGO, LOGO, 'logo-escoltas');
      } catch { /* Logo opcional */ }
    }
    const tx = logo ? MARGIN + LOGO + 14 : MARGIN;

    const estado = recibo.estado || (recibo.pagado ? 'Pagado' : 'Pendiente');
    const coloresEstado = {
      pagado: { fondo: [220, 252, 231], texto: [22, 101, 52] },
      aprobado: { fondo: [224, 242, 254], texto: [7, 89, 133] },
      pendiente: { fondo: [254, 243, 199], texto: [146, 64, 14] },
    };
    const colores = coloresEstado[estado.trim().toLowerCase()] || { fondo: [241, 245, 249], texto: [51, 65, 85] };
    const codTxt = pdfSafe(codigoRecibo(recibo, idx));
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    const codW = doc.getTextWidth(codTxt);
    doc.text(codTxt, PAGE_W - MARGIN, y + 16, { align: 'right' });

    const fechaDoc = recibo.pagado && recibo.fechaPago
      ? `Pagado el ${formatearFechaVe(recibo.fechaPago)}`
      : `Emitido el ${hoyTexto}`;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    const fechaW = doc.getTextWidth(pdfSafe(fechaDoc));
    doc.text(pdfSafe(fechaDoc), PAGE_W - MARGIN, y + 32, { align: 'right' });

    const maxEmpW = Math.max(140, PAGE_W - MARGIN - tx - Math.max(codW, fechaW) - 16);
    const empTxt = pdfSafe(recibo.empresa || 'ESCOLTAS · SEGURIDAD Y VIGILANCIA');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    let empSz = 15;
    doc.setFontSize(empSz);
    while (doc.getTextWidth(empTxt) > maxEmpW && empSz > 10) {
      empSz -= 0.5;
      doc.setFontSize(empSz);
    }
    doc.text(empTxt, tx, y + 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(pdfSafe(recibo.subtituloEmpresa || (recibo.pagado ? 'Comprobante de pago de personal' : 'Detalle de remuneración del personal')), tx, y + 32, { maxWidth: maxEmpW });

    const textoBadge = pdfSafe(estado.toUpperCase());
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    const anchoBadge = doc.getTextWidth(textoBadge) + 18;
    const xBadge = PAGE_W - MARGIN - anchoBadge;
    doc.setFillColor(...colores.fondo);
    doc.roundedRect(xBadge, y + 38, anchoBadge, 15, 7.5, 7.5, 'F');
    doc.setTextColor(...colores.texto);
    doc.text(textoBadge, xBadge + anchoBadge / 2, y + 48, { align: 'center' });

    y += Math.max(LOGO, 40) + 6;

    // Línea naranja corporativa (1.5 pt)
    doc.setDrawColor(...NARANJA);
    doc.setLineWidth(1.5);
    doc.line(MARGIN, y, PAGE_W - MARGIN, y);
    y += 14;

    // 2. TÍTULO FORMAL EN MAYÚSCULAS
    const titulo = recibo.pagado ? 'RECIBO DE PAGO DE NÓMINA' : 'DETALLE DE NÓMINA';
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    let fontSizeTitulo = 12;
    doc.setFontSize(fontSizeTitulo);
    while (doc.getTextWidth(titulo) > ANCHO_UTIL && fontSizeTitulo > 8) {
      fontSizeTitulo -= 0.5;
      doc.setFontSize(fontSizeTitulo);
    }
    doc.text(titulo, MARGIN, y);
    y += 14;

    // 3. REJILLA DE DATOS DEL TRABAJADOR
    const { lineas, totalDevengado, totalDeduccion, neto, sueldoBase, dias } = normalizarLineas(recibo);
    const salarioDiario = dias > 0 ? Math.round((sueldoBase / dias) * 100) / 100 : 0;
    const periodoTexto = textoPeriodoRecibo(recibo);
    const cedulaCod = [recibo.cedula, recibo.codigo].filter(Boolean).join(' · ') || '—';

    const abonosPorConfirmar = Number(recibo.abonosPorConfirmar) || 0;
    const saldoPorRegistrar = Math.max(0, neto - (Number(recibo.abonos) || 0) - abonosPorConfirmar);
    const filasDatos = [
      ['Trabajador', pdfSafe(recibo.nombre || '—'), 'Cédula / Código', pdfSafe(cedulaCod)],
      ['Cargo', pdfSafe(recibo.cargo || 'Escolta de Seguridad'), 'Departamento', pdfSafe(recibo.departamento || 'Operaciones')],
      ['Período', pdfSafe(periodoTexto), 'Días', pdfSafe(dias == null ? 'Sin registrar' : `${dias} trabajados`)],
      ['Estado de pago', pdfSafe(estado), 'Abonos confirmados', pdfSafe(recibo.abonos == null ? 'Sin datos' : usd(recibo.abonos))],
      ...(!recibo.pagado && recibo.abonos != null && abonosPorConfirmar > 0 ? [
        ['Registrado por confirmar', pdfSafe(usd(abonosPorConfirmar)), 'Saldo por registrar', pdfSafe(usd(saldoPorRegistrar))],
      ] : []),
      ['Salario del período', pdfSafe(usd(sueldoBase)), 'Salario Diario', pdfSafe(usd(salarioDiario))],
    ];

    autoTable(doc, {
      startY: y,
      body: filasDatos,
      margin: MARGENES_TABLA_PDF,
      theme: 'grid',
      styles: { fontSize: 8.5, cellPadding: 3, textColor: [15, 23, 42], lineColor: [203, 213, 225], lineWidth: 0.4 },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 92, fillColor: [248, 250, 252] },
        2: { fontStyle: 'bold', cellWidth: 92, fillColor: [248, 250, 252] },
      },
    });
    y = finalY(y) + 8;

    // 4. TABLA DE CONCEPTOS (Cabecera naranja #ff8a00, texto blanco centrado, pie gris bold)
    const filasTabla = lineas.map((ln, i) => [
      String(i + 1),
      pdfSafe(ln.concepto),
      ln.dias != null ? String(ln.dias) : '',
      ln.devengado > 0 || (ln.deduccion === 0 && i === 0) ? pdfSafe(usd(ln.devengado)) : '',
      ln.deduccion > 0 || (ln.devengado === 0 && i === lineas.length - 1) ? pdfSafe(usd(ln.deduccion)) : '',
    ]);

    autoTable(doc, {
      startY: y,
      head: [['#', 'CONCEPTO', 'DÍAS', 'DEVENGADO (USD)', 'DEDUCCIÓN (USD)']],
      body: filasTabla,
      foot: [
        [
          '',
          'TOTALES',
          '',
          { content: pdfSafe(usd(totalDevengado)), styles: { halign: 'right' } },
          { content: pdfSafe(usd(totalDeduccion)), styles: { halign: 'right' } },
        ],
        [
          '',
          recibo.pagado ? 'NETO PAGADO (USD)' : 'NETO DEL PERÍODO (USD)',
          '',
          '',
          { content: pdfSafe(usd(neto)), styles: { halign: 'right' } },
        ],
      ],
      margin: MARGENES_TABLA_PDF,
      theme: 'grid',
      styles: { fontSize: 8.5, cellPadding: 3, textColor: [15, 23, 42], lineColor: [203, 213, 225], lineWidth: 0.4 },
      headStyles: { fillColor: NARANJA, textColor: 255, fontStyle: 'bold', halign: 'center' },
      footStyles: { fillColor: GRIS_PIE, textColor: 20, fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 20, halign: 'center' },
        2: { cellWidth: 42, halign: 'center' },
        3: { halign: 'right', cellWidth: 112 },
        4: { halign: 'right', cellWidth: 112 },
      },
    });
    y = finalY(y) + 8;

    // 5. TEXTO DE CONFORMIDAD JUSTIFICADO
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    const delPeriodo = periodoTexto && periodoTexto !== '—' ? ` correspondiente al período del ${periodoTexto}` : '';
    const conformidad = recibo.pagado
      ? `Certifico haber recibido la cantidad de ${usd(neto)}, conforme a la totalidad de mi remuneración${delPeriodo}. Y firmo en señal de conformidad.`
      : recibo.abonos == null
        ? 'Detalle informativo. El saldo de pago no está disponible.'
        : abonosPorConfirmar > 0
          ? `Abonos confirmados: ${usd(recibo.abonos)}. Abonos registrados por confirmar: ${usd(abonosPorConfirmar)}. Saldo por registrar: ${usd(saldoPorRegistrar)}.`
          : `Saldo pendiente: ${usd(saldoPorRegistrar)}.`;
    const lineasConf = doc.splitTextToSize(pdfSafe(conformidad), ANCHO_UTIL);
    if (y + 10 + lineasConf.length * 10 > limiteInferiorPdf(PAGE_H)) {
      doc.addPage();
      y = MARGIN;
    }
    doc.text(lineasConf, MARGIN, y + 10, { align: 'justify', maxWidth: ANCHO_UTIL });
    y += 10 + lineasConf.length * 10;

    if (recibo.pagado) {
      // 6. FIRMA ÚNICA CENTRADA AL PIE DE LA HOJA (sin dividir entre páginas)
      const fy = limiteInferiorPdf(PAGE_H) - 42;
      if (y + 18 > fy) doc.addPage();
      const colW = (ANCHO_UTIL - 40) / 2;
      const x0 = (PAGE_W - colW) / 2;
      doc.setDrawColor(120);
      doc.setLineWidth(0.7);
      doc.line(x0, fy, x0 + colW, fy);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.text('Firma del trabajador', x0 + colW / 2, fy + 12, { align: 'center' });
      doc.setFont('helvetica', 'bold');
      doc.text(pdfSafe(recibo.nombre || ''), x0 + colW / 2, fy + 24, { align: 'center' });
    }

    // Nota discreta de estado y paginación en lote
    doc.setDrawColor(214, 220, 229);
    doc.setLineWidth(0.4);
    doc.line(MARGIN, PAGE_H - 28, PAGE_W - MARGIN, PAGE_H - 28);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfSafe(recibo.pagado ? 'Comprobante de pago · SISTEMA ESCOLTAS' : `Detalle de nómina · ${estado} · SISTEMA ESCOLTAS`),
      MARGIN,
      PAGE_H - 16,
    );
    if (recibos.length > 1) {
      doc.text(pdfSafe(`Recibo ${idx + 1} de ${recibos.length}`), PAGE_W - MARGIN, PAGE_H - 16, { align: 'right' });
    }
  });

  return doc;
}

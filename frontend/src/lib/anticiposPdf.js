/* ============================================================
   SISTEMA ESCOLTAS · Estado de Cuenta de Préstamos y Anticipos (Formato MGG)

   Adaptado fielmente de MGG (src/modules/rrhh/prestamosPdf.ts):
   - Encabezado centrado: logo institucional (42×42 pt), título en naranja
     #d9531e, subtítulo con empresa y línea de período / fecha de emisión.
   - 5 cajas métricas KPI con franja superior de color:
     TOTAL PRESTADO · TOTAL PAGADO · PENDIENTE · PRÉSTAMOS · CON SALDO.
   - Banner del trabajador con fondo cálido #fefcf8 y franja naranja izquierda
     (4 pt): nombre en mayúsculas, saldo pendiente en rojo a la derecha y
     ficha / C.I. / cargo / departamento debajo.
   - Tabla continua con cabecera naranja vibrante (#d9531e, texto blanco):
     FECHA · TIPO / ORIGEN · MOTIVO / NOTA DE ABONO · PRESTADO · PAGADO · SALDO · ESTADO,
     mostrando entregas, abonos aplicados y subtotal del trabajador.
   - Nota aclaratoria, bloque de firmas dobles (individual) y pie numerado.
   ============================================================ */
import { MARGEN_PDF, MARGENES_TABLA_PDF, anchoUtilPdf, limiteInferiorPdf, obtenerLogoDataUrl, pdfSafe } from './pdfLogo.js';

const NARANJA = [217, 83, 30]; // #d9531e
const GRIS = [100, 116, 139]; // #64748b
const TINTA = [15, 23, 42]; // #0f172a
const ROJO = [220, 38, 38]; // #dc2626
const VERDE = [22, 163, 74]; // #16a34a
const AZUL = [59, 130, 246]; // #3b82f6
const AMBER = [245, 158, 11]; // #f59e0b
const BORDE = [226, 232, 240]; // #e2e8f0
const FONDO_CARD = [255, 255, 255];
const FONDO_BANNER = [254, 252, 248];

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function simboloMoneda(moneda) {
  const m = String(moneda || 'USD').toUpperCase();
  if (m === 'USD' || m === 'USDT') return '$';
  if (m === 'VES' || m === 'BS') return 'Bs';
  if (m === 'EUR') return 'EUR';
  return m;
}

function fmtMonto(valor, moneda = 'USD') {
  const n = Number(valor) || 0;
  return `${simboloMoneda(moneda)} ${n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtFecha(valor) {
  if (!valor) return '-';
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

function textoRango(desde, hasta) {
  if (desde && hasta) return `Del ${fmtFecha(desde)} al ${fmtFecha(hasta)}`;
  if (desde) return `Desde el ${fmtFecha(desde)}`;
  if (hasta) return `Hasta el ${fmtFecha(hasta)}`;
  return 'Todos los períodos';
}

function encabezado(doc, logo, W, M, titulo, sub, rango, detallePersona) {
  const y = M;
  if (logo) {
    try {
      doc.addImage(logo, 'PNG', M, y - 2, 42, 42, 'logo-escoltas');
    } catch { /* Logo opcional */ }
  }
  const anchoCentro = Math.max(200, W - (M + 50) * 2);

  doc.setTextColor(...NARANJA);
  doc.setFont('helvetica', 'bold');
  let tSize = 14;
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
  const subLineas = doc.splitTextToSize(pdfSafe(sub), anchoCentro);
  doc.text(subLineas, W / 2, y + 24, { align: 'center' });

  const yLinea3 = y + 24 + subLineas.length * 10;
  doc.setFontSize(7.4);
  doc.setTextColor(...GRIS);
  const emision = fmtFecha(new Date().toISOString());
  const linea3 = [detallePersona, rango ? `Período: ${rango}` : '', `Emitido el ${emision}`]
    .filter(Boolean)
    .join(' · ');
  const linea3Wrap = doc.splitTextToSize(pdfSafe(linea3), anchoCentro);
  doc.text(linea3Wrap, W / 2, yLinea3, { align: 'center' });

  const yDiv = Math.max(y + 43, yLinea3 + linea3Wrap.length * 9 + 2);
  doc.setDrawColor(...BORDE);
  doc.setLineWidth(0.6);
  doc.line(M, yDiv, W - M, yDiv);

  return yDiv + 9;
}

function cajasMetricas(doc, W, M, y, cajas) {
  const gap = 6;
  const ancho = (anchoUtilPdf(W) - (cajas.length - 1) * gap) / cajas.length;
  const alto = 42;

  cajas.forEach((c, i) => {
    const x = M + i * (ancho + gap);
    doc.setDrawColor(...BORDE);
    doc.setLineWidth(0.6);
    doc.setFillColor(...FONDO_CARD);
    doc.roundedRect(x, y, ancho, alto, 3, 3, 'FD');

    // Franja de color superior
    doc.setFillColor(...c.topColor);
    doc.rect(x + 2, y, ancho - 4, 2.5, 'F');

    // Rótulo
    doc.setFont('helvetica', 'bold');
    let lblSz = 6.6;
    doc.setFontSize(lblSz);
    const lblTxt = pdfSafe(c.label);
    while (doc.getTextWidth(lblTxt) > ancho - 6 && lblSz > 5) {
      lblSz -= 0.3;
      doc.setFontSize(lblSz);
    }
    doc.setTextColor(...GRIS);
    doc.text(lblTxt, x + ancho / 2, y + 13, { align: 'center' });

    // Cifra (auto-ajuste si hay texto largo)
    doc.setFont('helvetica', 'bold');
    let sz = 10.8;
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

function cajasTotales5(doc, W, M, y, total, pagado, debe, cantPrestamos, cantConSaldo, moneda = 'USD') {
  return cajasMetricas(doc, W, M, y, [
    { label: 'TOTAL PRESTADO', valor: fmtMonto(total, moneda), topColor: NARANJA, valColor: TINTA },
    { label: 'TOTAL PAGADO', valor: fmtMonto(pagado, moneda), topColor: VERDE, valColor: VERDE },
    { label: 'PENDIENTE', valor: fmtMonto(debe, moneda), topColor: ROJO, valColor: debe > 0 ? ROJO : VERDE },
    { label: 'PRÉSTAMOS', valor: String(cantPrestamos), topColor: AZUL, valColor: TINTA },
    { label: 'CON SALDO', valor: String(cantConSaldo), topColor: AMBER, valColor: cantConSaldo > 0 ? AMBER : VERDE },
  ]);
}

function bannerTrabajador(doc, W, M, y, persona, saldoDebe, moneda = 'USD') {
  const alto = 34;
  const ancho = anchoUtilPdf(W);

  doc.setDrawColor(...BORDE);
  doc.setLineWidth(0.6);
  doc.setFillColor(...FONDO_BANNER);
  doc.roundedRect(M, y, ancho, alto, 3, 3, 'FD');

  // Franja vertical naranja izquierda (4 pt)
  doc.setFillColor(...NARANJA);
  doc.rect(M, y, 4, alto, 'F');

  const saldoTxt = pdfSafe(`Saldo pendiente: ${fmtMonto(saldoDebe, moneda)}`);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  const saldoW = doc.getTextWidth(saldoTxt);
  doc.setTextColor(...(saldoDebe > 0 ? ROJO : VERDE));
  doc.text(saldoTxt, W - M - 8, y + 13, { align: 'right' });

  const nombre = [persona?.nombre, persona?.apellido].filter(Boolean).join(' ').trim() || 'PERSONAL SIN NOMBRE';
  const maxNomW = Math.max(120, ancho - 28 - saldoW);
  let nomTxt = pdfSafe(nombre.toUpperCase());
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  while (doc.getTextWidth(nomTxt) > maxNomW && nomTxt.length > 6) nomTxt = nomTxt.slice(0, -1);
  if (nomTxt !== pdfSafe(nombre.toUpperCase())) nomTxt = nomTxt.trimEnd() + '…';
  doc.setTextColor(...TINTA);
  doc.text(nomTxt, M + 10, y + 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...GRIS);
  const ficha = persona?.ficha_nro || persona?.codigo || '';
  const lineaDatos = [
    ficha ? `Ficha ${ficha}` : '',
    persona?.cedula ? `C.I.: ${persona.cedula}` : '',
    persona?.cargo ? `Cargo: ${persona.cargo}` : '',
    persona?.departamento ? `Dpto: ${persona.departamento}` : '',
  ].filter(Boolean).join(' · ');
  let datosTxt = pdfSafe(lineaDatos || 'Personal operativo');
  while (doc.getTextWidth(datosTxt) > ancho - 20 && datosTxt.length > 8) datosTxt = datosTxt.slice(0, -1);
  if (datosTxt !== pdfSafe(lineaDatos || 'Personal operativo')) datosTxt = datosTxt.trimEnd() + '…';
  doc.text(datosTxt, M + 10, y + 26);

  return y + alto + 10;
}

function firmasDobles(doc, W, M, H, yActual) {
  const limite = limiteInferiorPdf(H);
  if (yActual > limite - 60) doc.addPage();
  const y = limite - 44;
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.6);
  const ancho = 190;
  doc.line(M, y, M + ancho, y);
  doc.line(W - M - ancho, y, W - M, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...GRIS);
  doc.text(pdfSafe('Firma del trabajador'), M + ancho / 2, y + 12, { align: 'center' });
  doc.text(pdfSafe('Por la empresa'), W - M - ancho / 2, y + 12, { align: 'center' });

  doc.setFontSize(7);
  doc.text(
    pdfSafe('El saldo se descuenta por cuotas en la nómina hasta saldar. Este documento refleja el estado a la fecha de emisión.'),
    W / 2,
    limite,
    { align: 'center' },
  );
}

function pieDePaginas(doc, W, H, M, texto) {
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setDrawColor(...BORDE);
    doc.setLineWidth(0.4);
    doc.line(M, H - 26, W - M, H - 26);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(130, 140, 150);
    doc.text(pdfSafe(texto), M, H - 15);
    doc.text(pdfSafe(`Página ${i} de ${paginas}`), W - M, H - 15, { align: 'right' });
  }
}

function tablaCuentaTrabajador(doc, autoTable, y, registrosTrabajador, monedaBase = 'USD') {
  const filas = [];
  const tipos = [];
  const debeFila = [];
  let tPrestado = 0;
  let tPagado = 0;
  let tDebe = 0;

  const ordenados = [...registrosTrabajador].sort((a, b) =>
    String(a.fecha_solicitud || a.created_at || '').localeCompare(String(b.fecha_solicitud || b.created_at || '')),
  );

  for (const reg of ordenados) {
    const moneda = reg.moneda || monedaBase;
    const etiqueta = reg.tipo === 'anticipo' ? 'Anticipo' : 'Préstamo';
    const otorgado = r2(reg.monto_total ?? 0);
    const saldo = r2(reg.saldo_pendiente ?? otorgado);
    const pagado = r2(Math.max(0, otorgado - saldo));
    const cuotas = Number(reg.cuotas) || 1;
    const fecha = fmtFecha(reg.fecha_solicitud || reg.created_at);
    const motivoBase = (reg.motivo || `${etiqueta} autorizado`).trim();
    const motivoCuotas = cuotas > 1 ? `${motivoBase} (${cuotas} cuotas)` : motivoBase;

    // Fila de entrega del préstamo/anticipo
    filas.push([
      fecha,
      etiqueta,
      motivoCuotas,
      fmtMonto(otorgado, moneda),
      '—',
      fmtMonto(otorgado, moneda),
      saldo > 0 ? 'Activo' : 'Saldado',
    ]);
    tipos.push('prestamo');
    debeFila.push(otorgado);

    // Si tiene abonos explícitos o monto ya aplicado, reflejar la(s) fila(s) de abono con saldo resultante
    if (Array.isArray(reg.pagos) && reg.pagos.length > 0) {
      let saldoCorrido = otorgado;
      for (const abono of reg.pagos) {
        const montoAbono = r2(abono.monto ?? 0);
        saldoCorrido = r2(Math.max(0, saldoCorrido - montoAbono));
        filas.push([
          `• ${fmtFecha(abono.fecha || abono.created_at)}`,
          `• ${abono.origen || 'Abono'}`,
          abono.nota || 'Abono a deuda registrado',
          '—',
          fmtMonto(montoAbono, moneda),
          fmtMonto(saldoCorrido, moneda),
          '',
        ]);
        tipos.push('abono');
        debeFila.push(saldoCorrido);
      }
    } else if (pagado > 0) {
      filas.push([
        `• ${fmtFecha(reg.updated_at || reg.fecha_solicitud || reg.created_at)}`,
        '• Abono aplicado',
        'Descuentos / abonos acumulados aplicados al saldo',
        '—',
        fmtMonto(pagado, moneda),
        fmtMonto(saldo, moneda),
        '',
      ]);
      tipos.push('abono');
      debeFila.push(saldo);
    }

    tPrestado = r2(tPrestado + otorgado);
    tPagado = r2(tPagado + pagado);
    tDebe = r2(tDebe + saldo);
  }

  filas.push([
    '',
    '',
    'Subtotal del trabajador',
    fmtMonto(tPrestado, monedaBase),
    fmtMonto(tPagado, monedaBase),
    fmtMonto(tDebe, monedaBase),
    tDebe > 0 ? 'Activo' : 'Saldado',
  ]);
  tipos.push('subtotal');
  debeFila.push(tDebe);

  autoTable(doc, {
    startY: y,
    head: [['FECHA', 'TIPO / ORIGEN', 'MOTIVO / NOTA DE ABONO', 'PRESTADO', 'PAGADO', 'SALDO', 'ESTADO'].map(pdfSafe)],
    body: filas.map((r) => r.map(pdfSafe)),
    theme: 'grid',
    headStyles: {
      fillColor: NARANJA,
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
      lineColor: [200, 70, 20],
      lineWidth: 0.5,
    },
    bodyStyles: { fontSize: 7.6, lineColor: BORDE, lineWidth: 0.4, valign: 'middle', overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 68, halign: 'center' },
      1: { cellWidth: 74, halign: 'left' },
      2: { cellWidth: 'auto', halign: 'left' },
      3: { cellWidth: 58, halign: 'right' },
      4: { cellWidth: 58, halign: 'right' },
      5: { cellWidth: 58, halign: 'right' },
      6: { cellWidth: 46, halign: 'center' },
    },
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const tipoFila = tipos[data.row.index];
      if (tipoFila === 'prestamo') {
        data.cell.styles.fontStyle = data.column.index === 2 ? 'normal' : 'bold';
        if (data.column.index === 2) data.cell.styles.textColor = [51, 65, 85];
        if (data.column.index === 3) data.cell.styles.textColor = TINTA;
        if (data.column.index === 4) data.cell.styles.textColor = VERDE;
        if (data.column.index === 5) data.cell.styles.textColor = debeFila[data.row.index] > 0 ? ROJO : VERDE;
        if (data.column.index === 6) data.cell.styles.textColor = debeFila[data.row.index] > 0 ? AMBER : VERDE;
        data.cell.styles.fillColor = [244, 245, 247];
      } else if (tipoFila === 'subtotal') {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = FONDO_BANNER;
        data.cell.styles.textColor = TINTA;
        if (data.column.index === 2) data.cell.styles.halign = 'right';
        if (data.column.index === 4) data.cell.styles.textColor = VERDE;
        if (data.column.index === 5) data.cell.styles.textColor = tDebe > 0 ? ROJO : VERDE;
        if (data.column.index === 6) data.cell.styles.textColor = tDebe > 0 ? AMBER : VERDE;
      } else {
        data.cell.styles.textColor = [71, 85, 105];
        if (data.column.index === 4) {
          data.cell.styles.textColor = VERDE;
          data.cell.styles.fontStyle = 'bold';
        }
        if (data.column.index === 5) data.cell.styles.textColor = debeFila[data.row.index] > 0 ? ROJO : VERDE;
        data.cell.styles.fillColor = [250, 252, 254];
      }
    },
    margin: MARGENES_TABLA_PDF,
  });

  return doc.lastAutoTable?.finalY ?? y;
}

export async function construirAnticiposPdf(registros, { individual = false, rango = null } = {}) {
  if (!registros?.length) throw new Error('No hay registros para exportar.');

  const [{ jsPDF }, { default: autoTable }, logo] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    obtenerLogoDataUrl().catch(() => null),
  ]);

  const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'portrait', compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = MARGEN_PDF;

  // Agrupar registros por trabajador (ordenando en consolidado de mayor a menor deuda)
  const gruposMap = new Map();
  let totalPrestado = 0;
  let totalPagado = 0;
  let totalDebe = 0;
  let cantConSaldo = 0;
  const monedas = new Set();

  for (const reg of registros) {
    const persona = reg.personal || {};
    const clave = reg.personal_id || persona.id || reg.id;
    const moneda = reg.moneda || 'USD';
    monedas.add(moneda);
    const otorgado = r2(reg.monto_total ?? 0);
    const saldo = r2(reg.saldo_pendiente ?? otorgado);
    const pagado = r2(Math.max(0, otorgado - saldo));

    totalPrestado = r2(totalPrestado + otorgado);
    totalPagado = r2(totalPagado + pagado);
    totalDebe = r2(totalDebe + saldo);
    if (saldo > 0) cantConSaldo += 1;

    if (!gruposMap.has(clave)) {
      gruposMap.set(clave, { persona, moneda, registros: [], debe: 0 });
    }
    const g = gruposMap.get(clave);
    g.registros.push(reg);
    g.debe = r2(g.debe + saldo);
  }

  const monedaBase = monedas.size === 1 ? [...monedas][0] : 'USD';
  const grupos = [...gruposMap.values()].sort((a, b) => b.debe - a.debe);
  const esIndividual = individual || grupos.length === 1;
  const primeraPersona = grupos[0]?.persona || {};
  const primerReg = grupos[0]?.registros?.[0];
  const tipoLabel = primerReg?.tipo === 'anticipo' ? 'ANTICIPO' : 'PRÉSTAMO';

  const titulo = esIndividual
    ? `ESTADO DE CUENTA · ${tipoLabel}`
    : 'PRÉSTAMOS Y ANTICIPOS · CONSOLIDADO';

  const nombreEmp = primeraPersona.empresa ? `Nómina ${primeraPersona.empresa}` : 'Nómina General';
  const subtitulo = `ESCOLTAS · SEGURIDAD Y VIGILANCIA · ${nombreEmp}`;
  const detalleEncabezado = esIndividual
    ? `${[primeraPersona.nombre, primeraPersona.apellido].filter(Boolean).join(' ').trim() || 'Personal'}${primerReg ? ` · ${tipoLabel === 'ANTICIPO' ? 'Anticipo' : 'Préstamo'} del ${fmtFecha(primerReg.fecha_solicitud || primerReg.created_at)}` : ''}`
    : `${grupos.length} trabajador(es) · ${registros.length} registro(s)`;

  doc.setProperties({ title: titulo, author: 'SISTEMA ESCOLTAS' });

  let y = encabezado(
    doc,
    logo,
    W,
    M,
    titulo,
    subtitulo,
    rango?.desde || rango?.hasta ? textoRango(rango?.desde, rango?.hasta) : (esIndividual ? '' : 'Todos los períodos'),
    detalleEncabezado,
  );

  // 1. Cinco cajas métricas superiores estilo MGG
  const kpiConSaldo = esIndividual ? cantConSaldo : grupos.filter((g) => g.debe > 0).length;
  y = cajasTotales5(doc, W, M, y, totalPrestado, totalPagado, totalDebe, registros.length, kpiConSaldo, monedaBase);

  // 2. Bloques por trabajador (Banner + Tabla naranja)
  for (const grupo of grupos) {
    if (y + 34 + 10 + 75 > limiteInferiorPdf(H)) {
      doc.addPage();
      y = M;
    }
    y = bannerTrabajador(doc, W, M, y, grupo.persona, grupo.debe, grupo.moneda);
    y = tablaCuentaTrabajador(doc, autoTable, y, grupo.registros, grupo.moneda) + 16;
  }

  // 3. Nota aclaratoria estilo MGG
  if (y > limiteInferiorPdf(H) - (esIndividual ? 90 : 34)) {
    doc.addPage();
    y = M;
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(120, 130, 140);
  doc.text(
    doc.splitTextToSize(
      pdfSafe(
        'Nota: Montos expresados en dólares americanos (USD) salvo indicación de otra divisa. PAGADO = suma de abonos aplicados (descuentos de nómina o pagos directos); SALDO = Monto total - Pagado.',
      ),
      anchoUtilPdf(W),
    ),
    M,
    y,
  );

  // 4. Firmas dobles (individual) y pie numerado
  if (esIndividual) {
    firmasDobles(doc, W, M, H, y + 24);
  }
  pieDePaginas(doc, W, H, M, 'ESTADO DE CUENTA DE PRÉSTAMOS Y ANTICIPOS · SISTEMA ESCOLTAS');

  return doc;
}

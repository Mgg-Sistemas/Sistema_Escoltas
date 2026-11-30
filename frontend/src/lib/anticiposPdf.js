import { generarPdf } from './reportes.js';

const MONTOS = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dinero = (valor, moneda) => moneda + ' ' + MONTOS.format(valor);

function sumar(totales, moneda, otorgado, saldo) {
  const total = totales.get(moneda) || { otorgado: 0, aplicado: 0, saldo: 0 };
  total.otorgado += otorgado;
  total.aplicado += otorgado - saldo;
  total.saldo += saldo;
  totales.set(moneda, total);
}

export async function construirAnticiposPdf(registros, { individual = false } = {}) {
  if (!registros.length) throw new Error('No hay registros para exportar.');
  const grupos = new Map();
  const totales = new Map();
  for (const reg of registros) {
    const persona = reg.personal;
    const clave = reg.personal_id || persona?.id || reg.id;
    if (!grupos.has(clave)) grupos.set(clave, { persona, filas: [], totales: new Map() });
    const grupo = grupos.get(clave);
    const moneda = reg.moneda || 'USD';
    const otorgado = Number(reg.monto_total ?? 0);
    const saldo = Number(reg.saldo_pendiente ?? otorgado);
    const fecha = String(reg.fecha_solicitud || reg.created_at || '').slice(0, 10);
    sumar(totales, moneda, otorgado, saldo);
    sumar(grupo.totales, moneda, otorgado, saldo);
    grupo.filas.push([
      reg.tipo === 'prestamo' ? 'Préstamo' : 'Anticipo',
      /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha.split('-').reverse().join('/') : '-',
      dinero(otorgado, moneda), Number(reg.cuotas) || 1,
      dinero(otorgado - saldo, moneda), dinero(saldo, moneda), reg.estado || '-',
    ]);
  }

  const tarjetas = [['Total otorgado', 'otorgado'], ['Total aplicado', 'aplicado'], ['Saldo pendiente', 'saldo']]
    .map(([etiqueta, campo]) => [etiqueta, [...totales].map(([moneda, sumas]) => dinero(sumas[campo], moneda))]);
  const secciones = [...grupos.values()].map(({ persona, filas, totales: saldos }) => {
    const nombre = [persona?.nombre, persona?.apellido].filter(Boolean).join(' ') || 'Personal sin nombre';
    return {
      titulo: nombre + (persona?.ficha_nro ? ' · Ficha ' + persona.ficha_nro : ''),
      detalle: 'Saldo pendiente · ' + [...saldos].map(([moneda, suma]) => dinero(suma.saldo, moneda)).join(' · '),
      filas,
    };
  });

  return generarPdf({
    titulo: individual ? 'Ficha de préstamo o anticipo' : 'Relación de préstamos y anticipos',
    columnas: ['Tipo', 'Fecha', 'Otorgado', 'Cuotas', 'Aplicado', 'Saldo', 'Estado'],
    tarjetas, secciones,
  });
}

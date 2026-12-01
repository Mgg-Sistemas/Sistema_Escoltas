import React, { useState } from 'react';
import { Button, Modal, useToast } from './ui.jsx';
import { actualizar, formatearMoneda, TABLAS, totalNomina } from '../lib/data.js';
import { leerNominaExcel, plantillaNominaExcel } from '../lib/importarNominaExcel.js';
import { descargarArchivo } from '../lib/reportes.js';

const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export default function ImportarNominaModal({ periodo, detalles, personas, cerrar, recargar }) {
  const toast = useToast();
  const [vista, setVista] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  const descargar = async () => {
    setOcupado(true);
    try {
      descargarArchivo(await plantillaNominaExcel(periodo, detalles, personas), MIME, `nomina-${periodo.fecha_inicio}.xlsx`);
    } catch (e) {
      toast.error('No se pudo generar la plantilla', e.message);
    } finally { setOcupado(false); }
  };

  const leer = async (e) => {
    const archivo = e.target.files[0];
    e.target.value = '';
    if (!archivo || ocupado) return;
    setVista(null);
    if (!/\.xlsx$/i.test(archivo.name) || archivo.size > 5 * 1024 * 1024) {
      setVista({ cambios: [], errores: ['Selecciona un archivo .xlsx de hasta 5 MB.'] });
      return;
    }
    setOcupado(true);
    try {
      setVista(await leerNominaExcel(await archivo.arrayBuffer(), periodo, detalles, personas));
    } catch (error) {
      setVista({ cambios: [], errores: [error.message || 'No se pudo leer el archivo.'] });
    } finally { setOcupado(false); }
  };

  const aplicar = async () => {
    if (ocupado || !vista?.cambios.length || vista.errores.length) return;
    setOcupado(true);
    let aplicados = 0;
    try {
      for (const { detalle, datos } of vista.cambios) {
        await actualizar(TABLAS.detallesNomina, detalle.id, datos, [
          { column: 'periodo_id', value: periodo.id },
          { column: 'estado', op: 'neq', value: 'pagado' },
          { column: 'updated_at', value: detalle.updated_at },
        ]);
        aplicados++;
      }
      toast.success('Nómina actualizada', `${aplicados} recibos corregidos.`);
      cerrar();
    } catch {
      setVista({ cambios: [], errores: [`Se actualizaron ${aplicados} de ${vista.cambios.length} recibos. Se detuvo la importación. Descarga una plantilla actualizada antes de reintentar.`] });
      toast.error('Se detuvo la importación de nómina');
    } finally {
      try { await recargar(); } finally { setOcupado(false); }
    }
  };

  return (
    <Modal open title="Importar nómina desde Excel" description={periodo.nombre} size="xl"
      onClose={() => { if (!ocupado) cerrar(); }}
      footer={<Button disabled={ocupado || !vista?.cambios.length || Boolean(vista?.errores.length)} onClick={aplicar}>
        Aplicar {vista?.cambios.length || ''} cambios
      </Button>}>
      <div className="space-y-4">
        <p className="text-sm text-slate-300">Descarga la plantilla del período, completa los importes en USD y sube el archivo para revisar los netos.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={descargar} disabled={ocupado}>Descargar plantilla</Button>
          <label className="text-sm">
            <span className="sr-only">Subir Excel de nómina</span>
            <input type="file" accept=".xlsx" onChange={leer} disabled={ocupado}
              className="max-w-full text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-slate-700 file:px-3 file:py-2 file:text-white" />
          </label>
        </div>
        {ocupado && <p role="status" className="text-sm">Procesando Excel…</p>}
        {vista?.errores.length > 0 && <ul role="alert" className="max-h-40 list-disc overflow-auto pl-5 text-sm text-amber-300">
          {vista.errores.map((mensaje) => <li key={mensaje}>{mensaje}</li>)}
        </ul>}
        {vista?.cambios.length > 0 && <div className="max-h-72 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-800 text-white"><tr>
              {['Trabajador', 'Sueldo base', 'Bonos', 'Descuentos', 'Neto anterior', 'Neto nuevo'].map((c) => <th key={c} scope="col" className="p-2">{c}</th>)}
            </tr></thead>
            <tbody>{vista.cambios.map(({ detalle, trabajador, neto, datos }) => (
              <tr key={detalle.id} className="border-b border-slate-700">
                <td className="p-2">{trabajador}</td>
                {[datos.sueldo_base, datos.bonos, datos.descuentos, totalNomina(detalle), neto].map((valor, i) => (
                  <td key={i} className="whitespace-nowrap p-2">{formatearMoneda(valor)}</td>
                ))}
              </tr>
            ))}</tbody>
          </table>
        </div>}
      </div>
    </Modal>
  );
}


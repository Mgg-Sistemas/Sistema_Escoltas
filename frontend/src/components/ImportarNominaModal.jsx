import React, { useState } from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { Badge, Button, Modal, useToast } from './ui.jsx';
import { actualizar, formatearMoneda, TABLAS } from '../lib/data.js';
import { leerNominaExcel, plantillaNominaExcel } from '../lib/importarNominaExcel.js';
import { descargarArchivo } from '../lib/reportes.js';

const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export default function ImportarNominaModal({ periodo, detalles, personas, cerrar, recargar }) {
  const toast = useToast();
  const [vista, setVista] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [archivoNombre, setArchivoNombre] = useState('');
  const [filtro, setFiltro] = useState('todas');
  const filas = vista?.filas ?? [];
  const invalidas = filas.filter(({ incidencias }) => incidencias.length > 0);
  const repetidas = filas.filter(({ repetida }) => repetida);
  const visibles = filtro === 'invalidas' ? invalidas : filtro === 'repetidas' ? repetidas
    : filtro === 'validas' ? filas.filter(({ incidencias }) => !incidencias.length) : filas;
  const puedeAplicar = !ocupado && Boolean(vista?.cambios.length) && !vista.errores.length && !invalidas.length;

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
    setArchivoNombre(archivo.name);
    setFiltro("todas");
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
    if (!puedeAplicar) return;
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
      footer={<div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-400">{vista && (invalidas.length || vista.errores.length)
          ? 'Corrige el archivo y vuelve a cargarlo para aplicar cambios.' : 'Revisa el resultado antes de actualizar el período.'}</p>
        <Button disabled={!puedeAplicar} onClick={aplicar}>{vista?.cambios.length ? `Aplicar ${vista.cambios.length} cambios` : 'Aplicar cambios'}</Button>
      </div>}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <section className="rounded-xl border border-slate-700 bg-slate-900/40 p-4">
            <h3 className="flex items-center gap-2 font-semibold"><FileSpreadsheet size={17} /> Plantilla del período</h3>
            <p className="my-2 text-sm text-slate-400">Completa los importes en USD y conserva los identificadores.</p>
            <Button variant="outline" size="sm" leftIcon={Download} onClick={descargar} disabled={ocupado}>Descargar plantilla</Button>
          </section>
          <label className="flex min-w-0 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-600 bg-slate-900/40 p-4 text-center hover:border-brand-400 focus-within:border-brand-400">
            <Upload size={19} className="text-brand-300" aria-hidden="true" />
            <span className="mt-2 break-all text-sm font-semibold" aria-live="polite">{archivoNombre || 'Seleccionar Excel'}</span>
            <span className="text-xs text-slate-400">.xlsx · Hasta 5 MB</span>
            <input type="file" accept=".xlsx" aria-label="Cargar Excel de nómina" onChange={leer} disabled={ocupado} className="sr-only" />
          </label>
        </div>
        {ocupado && <p role="status" className="text-sm">Procesando Excel…</p>}
        {vista?.errores.length > 0 && <ul role="alert" className="max-h-40 list-disc overflow-auto rounded-xl border border-rose-800/60 bg-rose-950/30 p-4 pl-8 text-sm text-rose-200">
          {vista.errores.map((mensaje) => <li key={mensaje}>{mensaje}</li>)}
        </ul>}
        {filas.length > 0 && <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Filtrar filas del Excel">
            {[['todas', 'Revisadas', filas.length], ['validas', 'Válidas', vista.cambios.length],
              ['invalidas', 'Con errores', invalidas.length], ['repetidas', 'Repetidas', repetidas.length]].map(([id, titulo, total]) => (
              <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)}
                className={`rounded-xl border p-3 text-left ${filtro === id ? 'border-brand-400 bg-brand-950/30' : 'border-slate-700 bg-slate-900/30'}`}>
                <span className="block text-xs text-slate-400">{titulo}</span>
                <span className="text-xl font-bold">{total}</span>
              </button>
            ))}
          </div>
          {repetidas.length > 0 && <p className="text-xs text-amber-300">El conteo de repetidas incluye todas las filas que comparten el mismo ID de recibo.</p>}
          <div className="max-h-80 overflow-auto rounded-xl border border-slate-700">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-800 text-white"><tr>
                {['Fila', 'Trabajador', 'Resultado', 'Celdas por corregir', 'Neto USD'].map((c) => <th key={c} scope="col" className="p-2">{c}</th>)}
              </tr></thead>
              <tbody>{visibles.map(({ numero, trabajador, codigo, incidencias, repetida, neto }) => (
                <tr key={numero} className="border-b border-slate-700">
                  <td className="p-2 font-mono">{numero}</td>
                  <td className="p-2">{trabajador}<span className="block text-xs text-slate-400">{codigo}</span></td>
                  <td className="p-2"><Badge tone={repetida ? 'amarillo' : incidencias.length ? 'rojo' : 'verde'}>
                    {repetida ? 'Repetida' : incidencias.length ? 'Inválida' : 'Válida'}
                  </Badge></td>
                  <td className="p-2">{incidencias.length ? <ul className="space-y-1 text-xs text-rose-200">{incidencias.map((error) => <li key={error}>{error}</li>)}</ul> : '—'}</td>
                  <td className="whitespace-nowrap p-2">{neto == null || incidencias.length ? '—' : formatearMoneda(neto)}</td>
                </tr>
              ))}</tbody>
            </table>
            {!visibles.length && <p className="p-3 text-sm text-slate-400">No hay filas para este filtro.</p>}
          </div>
        </>}
      </div>
    </Modal>
  );
}

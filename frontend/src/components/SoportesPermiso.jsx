import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api.js';
import { Button, useToast } from './ui.jsx';

export default function SoportesPermiso({ permisoId }) {
  const ruta = '/permisos/' + permisoId + '/soportes';
  const toast = useToast();
  const [archivos, setArchivos] = useState(null);
  const [error, setError] = useState(false);
  const [previa, setPrevia] = useState(null);
  const [abriendo, setAbriendo] = useState(false);

  useEffect(() => {
    const control = new AbortController();
    apiFetch(ruta, { senal: control.signal }).then(setArchivos).catch(() => {
      if (!control.signal.aborted) setError(true);
    });
    return () => control.abort();
  }, [ruta]);

  useEffect(() => {
    if (previa) return () => URL.revokeObjectURL(previa.url);
  }, [previa]);

  async function ver(nombre) {
    setAbriendo(true);
    try {
      const respuesta = await apiFetch(ruta + '/' + encodeURIComponent(nombre), { respuestaCruda: true });
      const archivo = await respuesta.blob();
      if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)) {
        throw new Error('Formato de soporte inesperado.');
      }
      setPrevia({ nombre, pdf: archivo.type === 'application/pdf', url: URL.createObjectURL(archivo) });
    } catch (fallo) {
      toast.error('No se pudo abrir el reposo', fallo.message);
    } finally {
      setAbriendo(false);
    }
  }

  return (
    <section className="space-y-3 border-t border-slate-700 pt-4">
      <h3 className="font-semibold">Reposo médico</h3>
      {error ? <p role="alert">No se pudieron consultar los soportes.</p>
        : !archivos ? <p role="status">Cargando soportes…</p>
          : archivos.length === 0 ? <p className="text-sm text-slate-400">Sin soportes adjuntos.</p>
            : <div className="flex flex-wrap gap-2">
              {archivos.map(({ nombre }) => (
                <Button key={nombre} size="sm" variant="outline" disabled={abriendo} onClick={() => ver(nombre)}>
                  {nombre.replace(/^reposo-(foto|pdf)-(\d+)\..+$/, (_, tipo, numero) => (tipo === 'pdf' ? 'PDF ' : 'Foto ') + numero)}
                </Button>
              ))}
            </div>}
      {previa && <div className="space-y-2">
        <div className="flex flex-wrap gap-3 text-sm">
          <a className="underline" href={previa.url} download={previa.nombre}>Descargar soporte</a>
          <button type="button" className="underline" onClick={() => setPrevia(null)}>Cerrar vista previa</button>
        </div>
        {previa.pdf
          ? <iframe title={previa.nombre} src={previa.url} className="h-96 w-full rounded-lg border border-slate-700" />
          : <img alt={previa.nombre} src={previa.url} className="mx-auto max-h-96 rounded-lg object-contain" />}
      </div>}
    </section>
  );
}

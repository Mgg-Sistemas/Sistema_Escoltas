import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api.js';
import { FORMATOS_SOPORTE_PERMISO } from '../lib/tiposPermiso.js';
import { Button, Input, useToast } from './ui.jsx';

export default function SoportesPermiso({ permisoId, adjuntar = false }) {
  const ruta = '/permisos/' + permisoId + '/soportes';
  const toast = useToast();
  const [archivos, setArchivos] = useState(null);
  const [error, setError] = useState(false);
  const [previa, setPrevia] = useState(null);
  const [abriendo, setAbriendo] = useState(false);
  const [subiendo, setSubiendo] = useState(false);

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
      toast.error('No se pudo abrir el soporte', fallo.message);
    } finally {
      setAbriendo(false);
    }
  }

  async function subir(evento) {
    const seleccion = Array.from(evento.currentTarget.files);
    evento.currentTarget.value = '';
    if (!seleccion.length || subiendo) return;
    const pdf = seleccion.filter((archivo) => archivo.type === 'application/pdf').length;
    const pdfGuardados = archivos.filter(({ nombre }) => nombre.endsWith('.pdf')).length;
    if (pdf + pdfGuardados > 2 || seleccion.length - pdf + archivos.length - pdfGuardados > 4
        || seleccion.some(({ type, size }) => !FORMATOS_SOPORTE_PERMISO.includes(type) || !size || size > 5 * 1024 * 1024)) {
      toast.warning('Adjunta hasta 4 fotos y 2 PDF, de 5 MB como máximo por archivo.');
      return;
    }
    setSubiendo(true);
    try {
      for (const archivo of seleccion) {
        const soporte = await apiFetch(ruta, { method: 'POST', body: archivo });
        setArchivos((actuales) => [...actuales, soporte]);
      }
      toast.success('Soportes adjuntados');
    } catch (fallo) {
      toast.error('No se pudieron adjuntar todos los soportes', fallo.message);
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <section className="space-y-3 border-t border-slate-700 pt-4">
      <h3 className="font-semibold">Soportes del permiso</h3>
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
      {adjuntar && archivos && <Input label="Adjuntar soportes (opcional)" type="file" multiple
        accept={FORMATOS_SOPORTE_PERMISO.join(',')} disabled={subiendo} onChange={subir}
        help={subiendo ? 'Adjuntando archivos…' : 'Hasta 4 fotos y 2 PDF, de 5 MB como máximo por archivo.'} />}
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

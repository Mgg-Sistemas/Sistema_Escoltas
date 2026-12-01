import React, { useState } from 'react';
import { ArrowLeft, Copy, FileText, MessageCircle } from 'lucide-react';
import { Button, Modal, useToast } from './ui.jsx';
import { mensajeReporteWhatsApp } from '../lib/reporteWhatsApp.js';
import VistaPreviaPdf from './VistaPreviaPdf.jsx';

export default function ReporteModulo({ titulo, archivo, columnas, filas, indicadores = [], pdfPersonalizado, deshabilitado = false }) {
  const toast = useToast();
  const [abierto, setAbierto] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const [documentoPdf, setDocumentoPdf] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const permiteExportar = !deshabilitado && filas.length > 0;
  const vistaPrevia = abierto ? filas.slice(0, 8) : [];
  const fecha = new Intl.DateTimeFormat('es-VE', { dateStyle: 'short', timeZone: 'America/Caracas' }).format(new Date());
  const tarjetas = [['Registros', filas.length], ...indicadores, ['Emitido', fecha]];
  const cerrar = () => {
    setMensaje(null);
    setAbierto(false);
  };

  const compartir = async () => {
    const text = mensaje.trim();
    if (!text) return;
    if (typeof navigator.share === 'function' && (navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches)) {
      try {
        await navigator.share({ text });
      } catch (error) {
        if (error.name !== 'AbortError') toast.error('No se pudo compartir. Puedes copiar el mensaje.');
      }
      return;
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener,noreferrer');
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(mensaje.trim());
      toast.success('Mensaje copiado');
    } catch {
      toast.error('Selecciona el texto del mensaje para copiarlo.');
    }
  };

  const exportar = async (formato) => {
    setProcesando(true);
    try {
      const { generarPdf, generarCsv, generarExcel, descargarArchivo } = await import('../lib/reportes.js');
      if (formato === 'pdf') {
        const pdf = pdfPersonalizado ? await pdfPersonalizado() : await generarPdf({ titulo, columnas, filas, tarjetas });
        setAbierto(false);
        setDocumentoPdf({ pdf, archivo: archivo + '.pdf' });
      } else if (formato === 'xlsx') {
        descargarArchivo(await generarExcel(columnas, filas), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', archivo + '.xlsx');
      } else {
        descargarArchivo(generarCsv(columnas, filas), 'text/csv;charset=utf-8', archivo + '.csv');
      }
    } catch {
      toast.error('No se pudo descargar el reporte. Intenta nuevamente.');
    } finally {
      setProcesando(false);
    }
  };

  return (
    <>
      <Button type="button" size="sm" variant="outline" leftIcon={FileText} aria-haspopup="dialog" onClick={() => setAbierto(true)}>
        Reporte
      </Button>

      <Modal
        open={abierto}
        onClose={cerrar}
        title={titulo}
        description={mensaje === null ? "Vista previa del reporte del módulo" : "Resumen de los registros incluidos en el reporte"}
        size="lg"
        footer={mensaje === null && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="primary" disabled={!permiteExportar || procesando} onClick={() => exportar('pdf')}>
              Ver PDF
            </Button>
            {[['xlsx', 'Excel'], ['csv', 'CSV']].map(([formato, etiqueta]) => (
              <Button key={formato} type="button" size="sm" variant="outline" disabled={!permiteExportar || procesando} onClick={() => exportar(formato)}>
                {etiqueta}
              </Button>
            ))}
            {permiteExportar && (
              <Button type="button" size="sm" variant="success" leftIcon={MessageCircle}
                onClick={() => setMensaje(mensajeReporteWhatsApp({ titulo, columnas, filas, indicadores, fecha }))}>
                Preparar WhatsApp
              </Button>
            )}
          </div>
        )}
      >
        {mensaje !== null ? (
          <section className="space-y-3 rounded-xl border border-brand-500/55 bg-chrome-800/50 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold"><MessageCircle size={16} aria-hidden="true" /> Mensaje de WhatsApp</h3>
              <Button size="sm" variant="outline" leftIcon={ArrowLeft} onClick={() => setMensaje(null)}>
                Volver al reporte
              </Button>
            </div>
            <textarea aria-label="Mensaje para WhatsApp" value={mensaje} onChange={(e) => setMensaje(e.target.value)}
              rows={9} className="block w-full resize-y rounded-lg border border-chrome-700 bg-chrome-900 p-3 text-sm leading-relaxed text-chrome-100" />
            <div className="grid gap-2 sm:grid-cols-2">
              <Button variant="success" leftIcon={MessageCircle} disabled={!mensaje.trim()} onClick={compartir}>Compartir por WhatsApp</Button>
              <Button variant="outline" leftIcon={Copy} disabled={!mensaje.trim()} onClick={copiar}>Copiar</Button>
            </div>
          </section>
        ) : deshabilitado ? (
          <p role="status" className="text-sm text-chrome-200">Cargando los datos del reporte…</p>
        ) : !filas.length ? (
          <p role="status" className="text-sm text-chrome-200">No hay registros para este reporte.</p>
        ) : (
          <div className="space-y-4">
            <dl className="flex flex-wrap gap-2">
              {tarjetas.map(([etiqueta, valor]) => (
                <div key={etiqueta} className="min-w-24 rounded-lg border border-brand-500/20 bg-brand-950/40 px-3 py-2">
                  <dt className="text-xs text-chrome-200">{etiqueta}</dt>
                  <dd className="font-semibold text-brand-300">{valor}</dd>
                </div>
              ))}
            </dl>
            <div className="overflow-x-auto rounded-lg border border-chrome-700" tabIndex={0} role="region" aria-label="Tabla de vista previa">
              <table className="w-full text-left text-sm">
                <thead className="bg-chrome-800 text-chrome-100">
                  <tr>{columnas.map((columna) => <th key={columna} scope="col" className="px-3 py-2">{columna}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-chrome-700">
                  {vistaPrevia.map((fila, indice) => (
                    <tr key={indice}>
                      {fila.map((valor, columna) => <td key={columna} className="break-words px-3 py-2">{valor ?? '—'}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filas.length > vistaPrevia.length && (
              <p className="text-xs text-chrome-200">Se muestran {vistaPrevia.length} de {filas.length} registros. Las descargas incluyen todos los registros del reporte.</p>
            )}
          </div>
        )}
      </Modal>
      <VistaPreviaPdf documento={documentoPdf} onClose={() => { setDocumentoPdf(null); setAbierto(true); }} />
    </>
  );
}

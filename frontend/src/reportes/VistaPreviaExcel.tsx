import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { Button, Modal, useToast } from '../components/ui.jsx';
import { descargarArchivo } from '../lib/reportes.js';
import { esErrorCargaReporte, exportarExcel } from './exportarModulo.ts';
import VistaPreviaReporte, { FILAS_PREVIA } from './VistaPreviaReporte.tsx';
import type { ModeloReporte } from './reporteModuloMoldeable.ts';

export interface DocumentoExcel {
  titulo: string;
  archivo: string;
  modelo: ModeloReporte;
}

export default function VistaPreviaExcel({ documento, onClose }: { documento: DocumentoExcel; onClose: () => void }) {
  const [pagina, setPagina] = useState(1);
  const [descargando, setDescargando] = useState(false);
  const toast = useToast();
  const paginas = Math.max(1, Math.ceil(documento.modelo.filas.length / FILAS_PREVIA));

  async function descargar() {
    if (descargando) return;
    setDescargando(true);
    try {
      const archivo = await exportarExcel(documento.titulo, documento.modelo);
      descargarArchivo(archivo, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', documento.archivo);
    } catch (error) {
      toast.error('No se pudo generar el Excel', esErrorCargaReporte(error)
        ? 'Actualiza la página para cargar el exportador y vuelve a intentar.'
        : error instanceof Error ? error.message : undefined);
    } finally {
      setDescargando(false);
    }
  }

  return (
    <Modal open size="xl" title="Vista previa de Excel" description={documento.archivo}
      onClose={() => { if (!descargando) onClose(); }}
      footer={<div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={descargando}>Volver</Button>
        <Button leftIcon={Download} onClick={descargar} loading={descargando}>Descargar Excel</Button>
      </div>}>
      <div className="space-y-4">
        <header className="flex items-center gap-3 border-b border-orange-500/60 pb-3">
          <img src="/logo-escoltas.png" alt="" className="h-12 w-12 object-contain" />
          <div>
            <p className="text-xs font-semibold text-orange-300">Sistema Escoltas · Seguridad y Vigilancia</p>
            <h2 className="font-semibold">{documento.titulo}</h2>
          </div>
        </header>
        <VistaPreviaReporte modelo={documento.modelo} presentacion="tabla" pagina={pagina} />
        {paginas > 1 && <nav aria-label="Páginas de Excel" className="flex flex-wrap items-center justify-end gap-2">
          <Button size="sm" variant="outline" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>Anterior</Button>
          <span className="text-sm" aria-live="polite">{pagina} de {paginas}</span>
          <Button size="sm" variant="outline" disabled={pagina === paginas} onClick={() => setPagina(pagina + 1)}>Siguiente</Button>
        </nav>}
      </div>
    </Modal>
  );
}

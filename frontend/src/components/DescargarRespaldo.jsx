import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { Button, Card, useToast } from './ui.jsx';
import { apiFetch } from '../lib/api.js';
import { descargarArchivo } from '../lib/reportes.js';

export default function DescargarRespaldo() {
  const [progreso, setProgreso] = useState(null);
  const toast = useToast();

  async function descargar() {
    setProgreso({ fase: 'Preparando respaldo…' });
    try {
      const respuesta = await apiFetch('/ajustes/respaldo', { method: 'POST', respuestaCruda: true });
      const tipo = respuesta.headers.get('Content-Type');
      if (!['application/sql', 'application/zip'].includes(tipo)) throw new Error('Formato de respaldo inesperado.');
      const total = Number(respuesta.headers.get('Content-Length'));
      const lector = respuesta.body.getReader();
      const partes = [];
      let recibido = 0;
      setProgreso({ fase: 'Descargando respaldo', porcentaje: total ? 0 : undefined });
      while (true) {
        const { done, value } = await lector.read();
        if (done) break;
        partes.push(value);
        recibido += value.byteLength;
        if (total) setProgreso({ fase: 'Descargando respaldo', porcentaje: Math.min(100, Math.floor(100 * recibido / total)) });
      }
      if (!recibido || (total && recibido !== total)) throw new Error('La descarga quedó incompleta.');
      const extension = tipo === 'application/zip' ? 'zip' : 'sql';
      descargarArchivo(new Blob(partes, { type: tipo }), tipo, 'escoltas-' + new Date().toISOString().replace(/[:.]/g, '-') + '.' + extension);
      toast.success('Respaldo descargado');
    } catch (error) {
      const errorPasarela = error.code === 'RESPUESTA_INVALIDA' && [502, 503, 504].includes(error.status);
      toast.error('No se pudo descargar el respaldo', errorPasarela
        ? 'El servidor de respaldo no respondió (HTTP ' + error.status + '). Revisa su configuración y los registros del despliegue.'
        : error.message);
    } finally {
      setProgreso(null);
    }
  }

  return (
    <Card title="Respaldo de base de datos" bodyClassName="space-y-3">
      <p className="text-sm text-slate-400">Descarga una copia SQL de la base de datos. Los respaldos de 10 MB o más se comprimen en ZIP.</p>
      <Button leftIcon={Download} disabled={Boolean(progreso)} onClick={descargar}>Descargar base de datos</Button>
      {progreso && <div className="space-y-1">
        <p role="status" className="text-sm">{progreso.fase}{progreso.porcentaje != null && ' · ' + progreso.porcentaje + '%'}</p>
        <progress className="w-full accent-orange-500" aria-label={progreso.fase} max={100} value={progreso.porcentaje} />
      </div>}
    </Card>
  );
}

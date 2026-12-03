import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api.js';
import { formatearFecha, formatearMoneda } from '../lib/data.js';
import { estadoLabel, estadoTone } from '../lib/constants.js';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import { Badge, Card } from './ui.jsx';

export default function ActividadEscolta({ turnos = false }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const cargar = useCallback(async (senal) => {
    try {
      const filas = await apiFetch(turnos ? '/me/turnos' : '/me/anticipos', { senal });
      if (!senal?.aborted) { setDatos(filas); setError(''); }
    } catch (err) {
      if (!senal?.aborted) setError(err.message);
    }
  }, [turnos]);
  useEffect(() => {
    const consulta = new AbortController();
    setDatos(null);
    setError('');
    void cargar(consulta.signal);
    return () => consulta.abort();
  }, [cargar]);
  useRealtimeRecarga(() => cargar(), { tablas: turnos ? ['asignaciones'] : ['anticipos_prestamos'] });

  return <Card title={turnos ? 'Mis turnos' : 'Mis anticipos y préstamos'}>
    {error ? <p role="alert">{error}</p> : datos == null ? <p role="status">Consultando…</p>
      : !datos.length ? <p className="text-sm text-slate-400">{turnos ? 'No tienes turnos registrados.' : 'No tienes anticipos ni préstamos registrados.'}</p>
        : <ul className="space-y-3">{datos.map((r) => <li key={r.id} className="space-y-1 rounded-xl border border-slate-700 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>{turnos ? r.turnos?.nombre || 'Turno asignado' : r.tipo === 'prestamo' ? 'Préstamo' : 'Anticipo'}</strong>
            <Badge tone={estadoTone(r.estado)}>{estadoLabel(r.estado)}</Badge>
          </div>
          {turnos ? <p className="text-sm text-slate-300">
            {[r.clientes?.nombre, formatearFecha(r.fecha_inicio), r.fecha_fin && 'Hasta ' + formatearFecha(r.fecha_fin)].filter(Boolean).join(' · ')}
          </p> : <p className="text-sm text-slate-300">
            {formatearMoneda(r.monto_total, r.moneda || 'USD')} · Saldo {formatearMoneda(r.saldo_pendiente, r.moneda || 'USD')} · {r.cuotas} cuotas
          </p>}
        </li>)}</ul>}
  </Card>;
}

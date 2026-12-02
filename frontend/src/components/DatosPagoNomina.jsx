import React, { useEffect, useState } from 'react';
import { Copy } from 'lucide-react';
import { apiFetch } from '../lib/api.js';
import { BANCOS_VE } from '../lib/bancosVE.js';
import { etiquetaMetodoPago } from '../lib/pagoMeta.js';
import { Button, useToast } from './ui.jsx';

const campos = {
  transferencia: [['banco', 'Banco'], ['cuenta', 'Número de cuenta'], ['tipo_cuenta', 'Tipo de cuenta'], ['titular', 'Titular'], ['cedula', 'Cédula o RIF']],
  pago_movil: [['banco', 'Banco'], ['telefono', 'Teléfono'], ['cedula', 'Cédula']],
  binance: [['nombre', 'Titular'], ['correo', 'Correo'], ['usuario', 'Usuario o alias'], ['binance_id', 'ID de Binance'], ['direccion', 'Dirección TRC20']],
  trc20: [['direccion', 'Dirección TRC20']],
};

export function tieneDatosPagoNomina(metodo) {
  return Object.hasOwn(campos, metodo);
}

export default function DatosPagoNomina({ escoltaId, metodo }) {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState(false);
  const toast = useToast();
  const nombreMetodo = etiquetaMetodoPago(metodo);

  useEffect(() => {
    const control = new AbortController();
    apiFetch(`/escoltas/${escoltaId}/datos-pago/nomina/${metodo}`, { senal: control.signal }).then((datos) => {
      if (!control.signal.aborted) setLista(datos);
    }).catch(() => {
      if (!control.signal.aborted) setError(true);
    });
    return () => control.abort();
  }, [escoltaId, metodo]);

  async function copiar(detalles) {
    try {
      await navigator.clipboard.writeText([nombreMetodo, ...detalles.map(([etiqueta, valor]) => etiqueta + ': ' + valor)].join('\n'));
      toast.success('Datos de pago copiados');
    } catch {
      toast.error('No se pudo copiar', 'Puedes seleccionar y copiar los datos del método.');
    }
  }

  return (
    <section aria-label="Datos guardados del método" className="space-y-2 rounded-xl border border-slate-700 bg-slate-900/40 p-3">
      <h3 className="text-sm font-semibold">{nombreMetodo} · Datos guardados</h3>
      {error ? <p role="alert" className="text-sm text-amber-300">No se pudieron consultar los datos guardados.</p>
        : lista === null ? <p role="status" className="text-sm text-slate-400">Consultando datos de pago…</p>
          : !lista.length ? <p className="text-sm text-slate-400">El trabajador no tiene datos guardados para este método.</p>
            : lista.map(({ id, datos }) => {
              const detalles = campos[metodo].filter(([clave]) => datos[clave]).map(([clave, etiqueta]) => {
                const valor = datos[clave];
                const banco = clave === 'banco' ? BANCOS_VE.find(({ codigo }) => codigo === valor) : null;
                return [etiqueta, banco ? valor + ' · ' + banco.nombre : valor];
              });
              return <div key={id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-700 p-2.5">
                <dl className="grid min-w-0 gap-x-5 gap-y-1 text-sm sm:grid-cols-2">
                  {detalles.map(([etiqueta, valor]) => <div key={etiqueta} className="min-w-0">
                    <dt className="text-xs text-slate-400">{etiqueta}</dt>
                    <dd className="select-text break-all text-slate-100">{valor}</dd>
                  </div>)}
                </dl>
                <Button type="button" size="sm" variant="outline" leftIcon={Copy} onClick={() => copiar(detalles)}>Copiar datos</Button>
              </div>;
            })}
    </section>
  );
}

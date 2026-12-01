import React, { useState } from 'react';
import { Bed, CalendarCheck2, ShieldCheck, UserCheck } from 'lucide-react';
import { Card, Modal } from './ui.jsx';
import { nombreCompleto } from '../lib/data.js';

const ESTADOS = [
  { id: 'turno', nombre: 'En turno', color: '#ff8a00', icono: CalendarCheck2 },
  { id: 'descanso', nombre: 'En descanso', color: '#60a5fa', icono: Bed },
  { id: 'disponibles', nombre: 'Disponibles', color: '#29c081', icono: UserCheck },
];

export default function DisponibilidadEscoltas({ grupos, cargando }) {
  const [seleccion, setSeleccion] = useState(null);
  const cantidades = ESTADOS.map(({ id }) => grupos[id].length);
  const totalGrafico = cantidades.reduce((suma, cantidad) => suma + cantidad, 0);

  let acumulado = 0;
  const estados = ESTADOS.map((estado, indice) => {
    const cantidad = cantidades[indice];
    const proporcion = totalGrafico ? cantidad / totalGrafico * 100 : 0;
    const inicio = acumulado;
    acumulado += proporcion;
    return { ...estado, cantidad, proporcion, segmento: `${estado.color} ${inicio}% ${acumulado}%` };
  });
  const visibles = estados.filter(({ cantidad }) => cantidad > 0);
  const fondo = visibles.length > 1
    ? `conic-gradient(${visibles.map(({ segmento }) => segmento).join(', ')})`
    : visibles[0]?.color ?? '#414853';
  const activo = estados.find(({ id }) => id === seleccion);
  const formato = (proporcion) => Math.round(proporcion) + '%';

  return (
    <Card title={<span className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-[#ff8a00]" aria-hidden="true" />Disponibilidad de Escoltas</span>}
      bodyClassName="pb-5">
      <div className="mx-auto grid max-w-3xl items-center gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] sm:gap-8" aria-busy={cargando}>
        <div className="relative mx-auto grid aspect-square w-full max-w-48 place-items-center rounded-full"
          style={{ background: fondo }}>
          <div className="absolute inset-[11%] grid place-content-center rounded-full border border-[#333944] bg-[#1c1f24] text-center shadow-inner" aria-live="polite">
            <strong className="text-4xl font-black tabular-nums text-slate-100">{activo?.cantidad ?? totalGrafico}</strong>
            <span className="text-xs font-semibold text-slate-300">{activo?.nombre ?? 'Personal total'}</span>
          </div>
        </div>

        <div className="space-y-2.5">
          {estados.map(({ id, nombre, cantidad, proporcion, color, icono: Icono }) => (
            <button key={id} type="button" aria-pressed={seleccion === id} aria-haspopup="dialog"
              disabled={cargando} onClick={() => setSeleccion(id)}
              className="w-full rounded-xl border border-[#414853] bg-[#1c1f24] px-3.5 py-2.5 text-left transition-colors hover:bg-[#2b3038] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff8a00] aria-pressed:border-slate-400 aria-pressed:bg-[#2b3038]">
              <span className="flex items-center gap-2 text-sm">
                <Icono className="h-4 w-4 shrink-0" style={{ color }} aria-hidden="true" />
                <span className="flex-1 font-semibold text-slate-100">{nombre}</span>
                <strong className="tabular-nums text-slate-100">{cantidad}</strong>
                <span className="w-12 text-right tabular-nums text-slate-300">{formato(proporcion)}</span>
              </span>
              <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[#414853]" aria-hidden="true">
                <span className="block h-full rounded-full motion-safe:transition-[width] motion-safe:duration-500"
                  style={{ backgroundColor: color, width: `${proporcion}%` }} />
              </span>
            </button>
          ))}
          {!totalGrafico && !cargando && <p className="text-sm text-slate-400">Sin personal para mostrar.</p>}
        </div>
      </div>
      {activo && <Modal open title={activo.nombre}
        description={`${activo.cantidad} integrantes · ${formato(activo.proporcion)} del personal activo`}
        onClose={() => setSeleccion(null)}>
        {activo.cantidad > 0 ? <ul className="divide-y divide-slate-700">
          {grupos[activo.id].map((persona) => (
            <li key={persona.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <span className="font-semibold">{nombreCompleto(persona)}</span>
              {persona.codigo && <span className="text-slate-400">{persona.codigo}</span>}
            </li>
          ))}
        </ul> : <p className="text-sm text-slate-400">No hay integrantes en este estado.</p>}
      </Modal>}
    </Card>
  );
}

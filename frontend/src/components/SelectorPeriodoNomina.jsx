import React, { useId, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown, Search } from 'lucide-react';
import { Badge } from './ui.jsx';
import { estadoLabel, estadoTone } from '../lib/constants.js';
import { formatearFecha } from '../lib/data.js';

const fechas = (p) => `${formatearFecha(p.fecha_inicio)} – ${formatearFecha(p.fecha_fin)}`;
const normalizar = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');

export default function SelectorPeriodoNomina({ label, periodos, valor, onChange }) {
  const id = useId();
  const boton = useRef(null);
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const actual = periodos.find((p) => p.id === valor);
  const termino = normalizar(busqueda.trim());
  const visibles = periodos.filter((p) => normalizar(`${p.nombre} ${fechas(p)} ${estadoLabel(p.estado)}`).includes(termino));
  const cerrar = () => { setAbierto(false); setBusqueda(''); };

  return (
    <div className="min-w-0 space-y-2" onKeyDown={(e) => {
      if (e.key !== 'Escape' || !abierto) return;
      e.stopPropagation();
      cerrar();
      boton.current?.focus();
    }}>
      <div id={id + '-etiqueta'} className="text-sm font-semibold text-slate-300">{label}</div>
      <button ref={boton} type="button" aria-labelledby={id + '-etiqueta ' + id + '-nombre'} aria-expanded={abierto}
        aria-controls={abierto ? id + '-opciones' : undefined} disabled={!periodos.length}
        onClick={() => abierto ? cerrar() : setAbierto(true)}
        className="flex w-full items-start gap-3 rounded-xl border border-[#414853] bg-[#2b3038] p-3 text-left hover:border-[#ff8a00]/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff8a00] disabled:opacity-70">
        <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-[#ff8a00]" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span id={id + '-nombre'} className="block break-words text-sm font-semibold leading-snug text-slate-100">{actual?.nombre || (periodos.length ? 'Seleccionar período' : 'Sin períodos registrados')}</span>
          {actual && <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
            <span>{fechas(actual)}</span>
            <Badge tone={estadoTone(actual.estado)}>{estadoLabel(actual.estado)}</Badge>
          </span>}
        </span>
        <ChevronDown className={`mt-0.5 h-5 w-5 shrink-0 text-slate-400 ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {abierto && <div id={id + '-opciones'} className="rounded-xl border border-[#414853] bg-[#23272e] p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input type="search" autoFocus value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
            aria-label="Buscar período" placeholder="Buscar período…"
            className="w-full rounded-lg border border-[#414853] bg-[#2b3038] py-2 pl-9 pr-3 text-sm text-slate-100 focus:border-[#ff8a00] focus:outline-none" />
        </div>
        <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
          {visibles.map((p) => <li key={p.id}>
            <button type="button" aria-current={p.id === valor ? 'true' : undefined}
              onClick={() => { onChange(p.id); cerrar(); boton.current?.focus(); }}
              className={`flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left focus-visible:outline focus-visible:outline-[#ff8a00] ${p.id === valor ? 'bg-[#ff8a00]/10' : 'hover:bg-[#2b3038]'}`}>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-semibold text-slate-100">{p.nombre}</span>
                <span className="mt-1 block text-xs text-slate-400">{fechas(p)} · {estadoLabel(p.estado)}</span>
              </span>
              {p.id === valor && <Check className="h-4 w-4 shrink-0 text-[#ff8a00]" aria-hidden="true" />}
            </button>
          </li>)}
        </ul>
        {!visibles.length && <p role="status" className="px-3 pb-2 text-sm text-slate-400">No hay períodos que coincidan.</p>}
      </div>}
    </div>
  );
}

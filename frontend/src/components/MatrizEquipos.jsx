import React, { useState } from 'react';
import {
  ArrowRightLeft,
  GripVertical,
  IdCard,
  Pencil,
  Shield,
  UsersRound,
} from 'lucide-react';
import { Badge } from './ui.jsx';
import { useFotoPersonal } from '../lib/fotosPersonal.js';
import { nombreCompleto } from '../lib/data.js';
import { estadoLabel, estadoTone } from '../lib/constants.js';

function MiniAvatar({ ficha }) {
  const foto = useFotoPersonal(ficha.foto_url);
  if (foto) {
    return (
      <img
        src={foto}
        alt=""
        className="h-9 w-9 shrink-0 rounded-lg border border-slate-700 object-cover"
        loading="lazy"
      />
    );
  }
  const iniciales = nombreCompleto(ficha)
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('');
  return (
    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#ff8a00]/90 text-[11px] font-black text-black">
      {iniciales}
    </span>
  );
}

export default function MatrizEquipos({
  grupos,
  personal,
  categoriaActiva,
  gradosPorId,
  nombreDestinoEquipo,
  puedeEditar,
  esAdmin,
  moviendoId,
  onMover,
  onVerFicha,
  onEditarFicha,
  onEditarEquipo,
  onSeleccionarGrupo,
}) {
  const [arrastrandoId, setArrastrandoId] = useState(null);
  const [destinoHover, setDestinoHover] = useState(null);

  const equipos = grupos.filter((g) => g.id !== 'todos');

  const iniciarArrastre = (e, ficha) => {
    if (!puedeEditar) return;
    setArrastrandoId(ficha.id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', ficha.id);
  };

  const terminarArrastre = () => {
    setArrastrandoId(null);
    setDestinoHover(null);
  };

  const soltarEnGrupo = (e, grupoId) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || arrastrandoId;
    setArrastrandoId(null);
    setDestinoHover(null);
    if (!id || !puedeEditar) return;
    onMover(id, grupoId);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#ff8a00]/25 bg-[#ff8a00]/5 px-4 py-2.5 text-xs text-slate-300">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="h-4 w-4 text-[#ff8a00] shrink-0" />
          <span>
            {puedeEditar
              ? 'Arrastra cualquier integrante de una columna a otra (o usa el selector rápido) para reasignarlo de grupo al instante.'
              : 'Vista matricial de distribución de personal por grupo.'}
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-400">
          {equipos.length} grupos · {personal.length} integrantes visibles
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 items-start">
        {equipos.map((grupo) => {
          const Icono = grupo.icon || Shield;
          const miembros = personal.filter((p) => (p.categoria || 'escolta') === grupo.id);
          const esActivo = categoriaActiva === grupo.id;
          const esDestino = destinoHover === grupo.id;
          const destinoTexto = nombreDestinoEquipo?.(grupo);

          return (
            <div
              key={grupo.id}
              onDragOver={(e) => {
                if (!puedeEditar) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (destinoHover !== grupo.id) setDestinoHover(grupo.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  setDestinoHover((actual) => (actual === grupo.id ? null : actual));
                }
              }}
              onDrop={(e) => soltarEnGrupo(e, grupo.id)}
              className={`flex flex-col rounded-2xl border transition-all duration-150 ${
                esDestino
                  ? 'border-2 border-dashed border-[#ff8a00] bg-[#ff8a00]/10 ring-2 ring-[#ff8a00]/30 scale-[1.01]'
                  : esActivo
                    ? 'border-[#ff8a00]/70 bg-[#151922] shadow-lg shadow-[#ff8a00]/10'
                    : 'border-slate-800 bg-[#12151c] hover:border-slate-700'
              }`}
            >
              {/* Cabecera del Grupo */}
              <div
                className={`flex items-center justify-between gap-2 border-b px-3.5 py-3 rounded-t-2xl ${
                  esActivo ? 'border-[#ff8a00]/30 bg-[#ff8a00]/10' : 'border-slate-800/80 bg-[#161a23]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSeleccionarGrupo?.(grupo.id)}
                  className="flex items-center gap-2 min-w-0 text-left"
                >
                  {grupo.emoji ? (
                    <span aria-hidden="true" className="text-base leading-none shrink-0">
                      {grupo.emoji}
                    </span>
                  ) : (
                    <Icono className="h-4 w-4 text-[#ff8a00] shrink-0" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-black uppercase tracking-wide text-white">
                      {grupo.label}
                    </h3>
                    {destinoTexto && (
                      <p className="truncate text-[10px] text-slate-400">
                        {grupo.destino?.tipo === 'persona' ? 'Persona' : 'Lugar'} · {destinoTexto}
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-mono font-bold ${
                      esActivo
                        ? 'bg-[#ff8a00] text-black'
                        : 'bg-slate-800 text-slate-200 border border-slate-700'
                    }`}
                  >
                    {miembros.length}
                  </span>
                  {esAdmin && (
                    <button
                      type="button"
                      onClick={() => onEditarEquipo?.(grupo)}
                      title={`Editar ${grupo.label}`}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Zona de Integrantes */}
              <div className="p-2.5 space-y-2 min-h-[140px] max-h-[540px] overflow-y-auto">
                {esDestino && (
                  <div className="rounded-xl border border-dashed border-[#ff8a00] bg-[#ff8a00]/15 px-3 py-2 text-center text-[11px] font-bold text-[#ffd54a]">
                    Soltar aquí para asignar a {grupo.label}
                  </div>
                )}

                {miembros.length === 0 ? (
                  <div
                    className={`flex flex-col items-center justify-center rounded-xl border border-dashed py-8 px-3 text-center transition ${
                      esDestino
                        ? 'border-[#ff8a00]/60 text-[#ffd54a]'
                        : 'border-slate-800 text-slate-500'
                    }`}
                  >
                    <UsersRound className="h-6 w-6 mb-1.5 opacity-50" />
                    <p className="text-xs font-semibold">Sin integrantes</p>
                    {puedeEditar && (
                      <p className="text-[11px] mt-0.5 opacity-80">Arrastra un escolta aquí</p>
                    )}
                  </div>
                ) : (
                  miembros.map((ficha) => {
                    const enArrastre = arrastrandoId === ficha.id;
                    const guardandoEsta = moviendoId === ficha.id;
                    const grado = ficha.grado_id ? gradosPorId[ficha.grado_id] : null;

                    return (
                      <div
                        key={ficha.id}
                        draggable={puedeEditar && !guardandoEsta}
                        onDragStart={(e) => iniciarArrastre(e, ficha)}
                        onDragEnd={terminarArrastre}
                        className={`group rounded-xl border p-2.5 transition-all ${
                          puedeEditar ? 'cursor-grab active:cursor-grabbing' : ''
                        } ${
                          enArrastre
                            ? 'opacity-45 scale-[0.98] border-[#ff8a00] bg-[#ff8a00]/10'
                            : guardandoEsta
                              ? 'opacity-60 border-amber-500/60 bg-slate-900/90'
                              : 'border-slate-800/90 bg-[#181c26] hover:border-[#ff8a00]/50 hover:bg-[#1d2230]'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          {puedeEditar && (
                            <GripVertical
                              className="mt-2 h-4 w-4 shrink-0 text-slate-600 group-hover:text-[#ff8a00] transition"
                              aria-hidden="true"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => onVerFicha?.(ficha)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                            title="Abrir carnet y expediente"
                          >
                            <MiniAvatar ficha={ficha} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {grado && (
                                  <span className="shrink-0 rounded bg-[#ff8a00]/15 border border-[#ff8a00]/40 px-1.5 py-0.2 text-[10px] font-black text-[#ffd54a] font-mono">
                                    {grado}
                                  </span>
                                )}
                                <p className="truncate text-xs font-bold text-slate-100">
                                  {nombreCompleto(ficha)}
                                </p>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] font-mono text-slate-400">
                                {ficha.codigo || 'S/C'} · C.I. {ficha.cedula || '—'}
                              </p>
                            </div>
                          </button>
                        </div>

                        <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-2">
                          <div className="flex items-center gap-1.5">
                            <Badge tone={estadoTone(ficha.estado)}>{estadoLabel(ficha.estado)}</Badge>
                            <button
                              type="button"
                              onClick={() => onVerFicha?.(ficha)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/80 px-2 py-1 text-[10px] font-bold text-slate-300 hover:border-[#ff8a00] hover:text-[#ffd54a] transition"
                              title="Ver Carnet y Foto CI"
                            >
                              <IdCard className="h-3 w-3" /> Carnet
                            </button>
                            {puedeEditar && (
                              <button
                                type="button"
                                onClick={() => onEditarFicha?.(ficha)}
                                className="rounded-lg border border-slate-700 bg-slate-900/80 p-1 text-slate-400 hover:border-slate-500 hover:text-white transition"
                                title="Editar ficha"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                          </div>

                          {puedeEditar && (
                            <select
                              aria-label={`Mover ${nombreCompleto(ficha)} a otro grupo`}
                              value={grupo.id}
                              disabled={guardandoEsta}
                              onChange={(e) => onMover(ficha.id, e.target.value)}
                              className="max-w-[125px] truncate rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] font-bold text-slate-200 focus:border-[#ff8a00] focus:outline-none"
                            >
                              {equipos.map((eq) => (
                                <option key={eq.id} value={eq.id}>
                                  {eq.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Landmark, List, Search, X } from 'lucide-react';
import {
  esFeriadoBancario,
  esFinDeSemana,
  hoyVE,
  listarFeriadosSudeban,
} from '../lib/calendarioBancario.js';

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatearFechaVE(iso) {
  const parts = String(iso || '').slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export default function CalendarioBancarioView({ fechaHoy }) {
  const hoyStr = fechaHoy || hoyVE();
  const anioActual = Number(hoyStr.slice(0, 4)) || 2026;
  const mesActual = (Number(hoyStr.slice(5, 7)) || 1) - 1;

  const [anio, setAnio] = useState(anioActual);
  const [vista, setVista] = useState('calendario'); // 'calendario' | 'lista'
  const [mes, setMes] = useState(mesActual);
  const [filtroTipo, setFiltroTipo] = useState('todos'); // 'todos' | 'bancario' | 'nacional'
  const [busqueda, setBusqueda] = useState('');

  const feriadosAnio = useMemo(() => listarFeriadosSudeban(anio), [anio]);

  const feriadosFiltradosLista = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return feriadosAnio.filter((f) => {
      if (filtroTipo === 'bancario' && f.tipo !== 'bancario') return false;
      if (filtroTipo === 'nacional' && f.tipo !== 'nacional') return false;
      if (!q) return true;
      return (
        f.motivo.toLowerCase().includes(q)
        || f.fecha.includes(q)
        || formatearFechaVE(f.fecha).includes(q)
        || f.diaNombre.toLowerCase().includes(q)
      );
    });
  }, [feriadosAnio, filtroTipo, busqueda]);

  const mapaFeriados = useMemo(() => {
    const map = new Map();
    feriadosAnio.forEach((f) => map.set(f.fecha, f));
    return map;
  }, [feriadosAnio]);

  const conteoPorMes = useMemo(() => {
    const counts = new Array(12).fill(0);
    feriadosAnio.forEach((f) => {
      const m = parseInt(f.fecha.slice(5, 7), 10) - 1;
      if (m >= 0 && m < 12) counts[m]++;
    });
    return counts;
  }, [feriadosAnio]);

  const feriadosMes = useMemo(() => {
    const prefix = `${anio}-${pad2(mes + 1)}`;
    return feriadosAnio.filter((f) => f.fecha.startsWith(prefix));
  }, [feriadosAnio, anio, mes]);

  const diasMes = useMemo(() => {
    const primerDia = new Date(Date.UTC(anio, mes, 1, 12, 0, 0));
    const ultimoDia = new Date(Date.UTC(anio, mes + 1, 0, 12, 0, 0));
    const totalDias = ultimoDia.getUTCDate();
    let primerDiaSemana = primerDia.getUTCDay() - 1;
    if (primerDiaSemana === -1) primerDiaSemana = 6;

    const celdas = [];
    for (let i = 0; i < primerDiaSemana; i++) {
      celdas.push({ dia: null, iso: '', feriado: null, esFinde: false, esHoy: false });
    }
    for (let d = 1; d <= totalDias; d++) {
      const iso = `${anio}-${pad2(mes + 1)}-${pad2(d)}`;
      celdas.push({
        dia: d,
        iso,
        feriado: mapaFeriados.get(iso) || null,
        esFinde: esFinDeSemana(iso),
        esHoy: iso === hoyStr,
      });
    }
    return celdas;
  }, [anio, mes, mapaFeriados, hoyStr]);

  const feriadoHoy = useMemo(() => {
    if (!esFeriadoBancario(hoyStr)) return null;
    const listaHoy = listarFeriadosSudeban(Number(hoyStr.slice(0, 4)));
    return listaHoy.find((f) => f.fecha === hoyStr) || null;
  }, [hoyStr]);

  const cambiarMes = (delta) => {
    setMes((m) => {
      const nuevo = m + delta;
      if (nuevo < 0) {
        setAnio((a) => a - 1);
        return 11;
      }
      if (nuevo > 11) {
        setAnio((a) => a + 1);
        return 0;
      }
      return nuevo;
    });
  };

  return (
    <div className="space-y-4">
      {feriadoHoy && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/50 bg-amber-500/15 p-3.5">
          <Landmark className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-amber-500/25 border border-amber-500/40 px-2 py-0.5 text-[11px] font-black uppercase text-amber-300">
                ¡HOY ES {feriadoHoy.tipo === 'bancario' ? 'DÍA BANCARIO' : 'FERIADO NACIONAL'}!
              </span>
              <strong className="text-sm text-white">{feriadoHoy.motivo}</strong>
            </div>
            <p className="text-xs text-slate-300">
              Los bancos no operan hoy (SUDEBAN). La tasa oficial del BCV rige con{' '}
              <strong className="text-amber-300">
                fecha valor del {feriadoHoy.diaEfectivoNombre} ({formatearFechaVE(feriadoHoy.fechaEfectivaBcv)})
              </strong>.
            </p>
          </div>
        </div>
      )}

      {/* Barra superior: Año y Vista */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-400 mr-1">Año:</span>
          {[2025, 2026, 2027].map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAnio(a)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                anio === a
                  ? 'bg-[#ff8a00] text-black shadow'
                  : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {a}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center rounded-xl border border-slate-700 bg-slate-900 p-0.5">
          <button
            type="button"
            onClick={() => setVista('calendario')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              vista === 'calendario' ? 'bg-[#ff8a00] text-black' : 'text-slate-400 hover:text-white'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Calendario
          </button>
          <button
            type="button"
            onClick={() => setVista('lista')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              vista === 'lista' ? 'bg-[#ff8a00] text-black' : 'text-slate-400 hover:text-white'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Lista ({feriadosAnio.length})
          </button>
        </div>
      </div>

      {vista === 'calendario' ? (
        <div className="space-y-3">
          {/* Meses rápidos */}
          <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
            {MESES_CORTOS.map((mNombre, idx) => {
              const activo = mes === idx;
              const cant = conteoPorMes[idx];
              return (
                <button
                  key={mNombre}
                  type="button"
                  onClick={() => setMes(idx)}
                  className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                    activo
                      ? 'bg-[#ff8a00] text-black'
                      : 'border border-slate-800 bg-[#141821] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span>{mNombre}</span>
                  {cant > 0 && (
                    <span
                      className={`rounded-full px-1.5 text-[10px] font-mono ${
                        activo ? 'bg-black/25 text-black' : 'bg-amber-500/25 text-amber-300'
                      }`}
                    >
                      {cant}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Navegación del mes */}
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#161a23] px-3 py-2">
            <button
              type="button"
              onClick={() => cambiarMes(-1)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
              {MESES[(mes + 11) % 12]}
            </button>
            <div className="text-center">
              <strong className="text-sm font-black text-white">{MESES[mes]} {anio}</strong>
              <p className="text-[11px] text-slate-400">
                {feriadosMes.length === 0
                  ? 'Sin feriados bancarios este mes'
                  : `${feriadosMes.length} feriado(s) oficial(es) SUDEBAN`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => cambiarMes(1)}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              {MESES[(mes + 1) % 12]}
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Rejilla de días */}
          <div className="grid grid-cols-7 gap-1.5 rounded-xl border border-slate-800 bg-[#0e1118] p-2.5">
            {DIAS_SEMANA.map((d, idx) => (
              <div
                key={d}
                className={`py-1 text-center text-[11px] font-bold uppercase ${
                  idx >= 5 ? 'text-slate-500' : 'text-slate-300'
                }`}
              >
                {d}
              </div>
            ))}
            {diasMes.map((celda, idx) => {
              if (!celda.dia) {
                return <div key={`vacio-${idx}`} className="h-14 rounded-lg bg-transparent" />;
              }
              const esBanc = celda.feriado?.tipo === 'bancario';
              const esNac = celda.feriado?.tipo === 'nacional';
              return (
                <div
                  key={celda.iso}
                  title={
                    celda.feriado
                      ? `${celda.feriado.motivo} (${esBanc ? 'Feriado Bancario' : 'Feriado Nacional'}) · Fecha valor BCV: ${celda.feriado.diaEfectivoNombre} ${formatearFechaVE(celda.feriado.fechaEfectivaBcv)}`
                      : celda.esFinde
                        ? 'Fin de semana (no bancario)'
                        : formatearFechaVE(celda.iso)
                  }
                  className={`flex flex-col justify-between rounded-lg border p-1.5 min-h-[58px] transition ${
                    celda.esHoy
                      ? 'border-[#ff8a00] bg-[#ff8a00]/15 ring-1 ring-[#ff8a00]/50'
                      : esBanc
                        ? 'border-amber-500/50 bg-amber-500/15'
                        : esNac
                          ? 'border-rose-500/50 bg-rose-500/15'
                          : celda.esFinde
                            ? 'border-slate-800/60 bg-slate-900/40'
                            : 'border-slate-800/80 bg-[#151923]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-mono font-bold ${
                        celda.esHoy
                          ? 'text-[#ffd54a]'
                          : esBanc
                            ? 'text-amber-300'
                            : esNac
                              ? 'text-rose-300'
                              : celda.esFinde
                                ? 'text-slate-500'
                                : 'text-slate-200'
                      }`}
                    >
                      {celda.dia}
                    </span>
                    {celda.esHoy && (
                      <span className="rounded bg-[#ff8a00] px-1 text-[9px] font-black text-black">HOY</span>
                    )}
                  </div>
                  {celda.feriado && (
                    <span
                      className={`line-clamp-2 text-[9px] font-semibold leading-tight ${
                        esBanc ? 'text-amber-200' : 'text-rose-200'
                      }`}
                    >
                      {celda.feriado.motivo}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Leyenda y detalle del mes */}
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500/60 border border-amber-400" />
              Lunes / Feriado Bancario SUDEBAN
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/60 border border-rose-400" />
              Feriado Nacional
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#ff8a00]/50 border border-[#ff8a00]" />
              Hoy
            </span>
          </div>

          {feriadosMes.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-slate-800 bg-[#141821] p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#ff8a00]">
                Feriados de {MESES[mes]} {anio}
              </p>
              {feriadosMes.map((f) => (
                <div key={f.fecha} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0e1118] px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-200">{formatearFechaVE(f.fecha)}</span>
                    <span className="text-slate-400">({f.diaNombre})</span>
                    <span className="font-semibold text-white">{f.motivo}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      f.tipo === 'bancario'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    }`}>
                      {f.tipo === 'bancario' ? 'Bancario' : 'Nacional'}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Valor BCV: <strong className="text-slate-200">{f.diaEfectivoNombre} {formatearFechaVE(f.fechaEfectivaBcv)}</strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Filtros vista lista */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar feriado por nombre, fecha o día…"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-8 pr-7 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#ff8a00] focus:outline-none"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1">
              {[
                ['todos', 'Todos'],
                ['bancario', 'Bancarios'],
                ['nacional', 'Nacionales'],
              ].map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFiltroTipo(id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                    filtroTipo === id
                      ? 'bg-[#ff8a00] text-black'
                      : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[420px] overflow-y-auto rounded-xl border border-slate-800 bg-[#0e1118]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#161a23] text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="p-2.5">Fecha</th>
                  <th className="p-2.5">Día</th>
                  <th className="p-2.5">Motivo (SUDEBAN)</th>
                  <th className="p-2.5">Tipo</th>
                  <th className="p-2.5">Fecha Valor BCV</th>
                </tr>
              </thead>
              <tbody>
                {feriadosFiltradosLista.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-400">
                      Sin feriados que coincidan con el filtro.
                    </td>
                  </tr>
                ) : (
                  feriadosFiltradosLista.map((f) => (
                    <tr key={f.fecha} className="border-t border-slate-800/80 hover:bg-slate-800/30">
                      <td className="p-2.5 font-mono font-bold text-slate-200 whitespace-nowrap">{formatearFechaVE(f.fecha)}</td>
                      <td className="p-2.5 text-slate-400 whitespace-nowrap">{f.diaNombre}</td>
                      <td className="p-2.5 font-semibold text-white">{f.motivo}</td>
                      <td className="p-2.5">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          f.tipo === 'bancario'
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        }`}>
                          {f.tipo === 'bancario' ? 'Bancario' : 'Nacional'}
                        </span>
                      </td>
                      <td className="p-2.5 font-mono text-slate-300 whitespace-nowrap">
                        {f.diaEfectivoNombre} {formatearFechaVE(f.fechaEfectivaBcv)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

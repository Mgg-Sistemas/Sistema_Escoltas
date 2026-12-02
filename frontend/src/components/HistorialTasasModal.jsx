import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import CalculadoraTasas from './CalculadoraTasas.jsx';
import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  DollarSign,
  Landmark,
  Pencil,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  X,
} from 'lucide-react';
import { SelectorBuscable, Button, Modal, useToast } from './ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';
import { diaSemanaNombre, hoyVE, proximoDiaHabilBancario } from '../lib/calendarioBancario.js';
import CalendarioBancarioView from './CalendarioBancarioView.jsx';
import ExportarModuloModal from '../reportes/ExportarModuloModal.tsx';
import { reporteTasas } from '../reportes/fuentesReportes.js';

function fmtBs(n) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return `Bs. ${Number(n).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

function fmtFecha(iso) {
  const p = String(iso || '').slice(0, 10).split('-');
  if (p.length !== 3) return iso || '—';
  return `${p[2]}/${p[1]}/${p[0]}`;
}

function isoDate(d) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' }).format(d);
}

function rangoPreset(preset) {
  const hoy = new Date();
  const h = isoDate(hoy);
  if (preset === 'hoy') return { fecha: '', desde: h, hasta: h };
  if (preset === 'ayer') {
    const a = new Date(hoy);
    a.setDate(a.getDate() - 1);
    const s = isoDate(a);
    return { fecha: '', desde: s, hasta: s };
  }
  if (preset === '7d') {
    const d = new Date(hoy);
    d.setDate(d.getDate() - 6);
    return { fecha: '', desde: isoDate(d), hasta: h };
  }
  if (preset === '30d') {
    const d = new Date(hoy);
    d.setDate(d.getDate() - 29);
    return { fecha: '', desde: isoDate(d), hasta: h };
  }
  if (preset === 'mes') {
    const d = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    return { fecha: '', desde: isoDate(d), hasta: h };
  }
  const ini = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  const fin = new Date(hoy.getFullYear(), hoy.getMonth(), 0);
  return { fecha: '', desde: isoDate(ini), hasta: isoDate(fin) };
}

function etiquetaMoneda(m) {
  if (m === 'USD') return 'USD (BCV)';
  if (m === 'EUR') return 'EUR (BCV)';
  if (m === 'USDT') return 'USDT (Binance)';
  return m;
}

function etiquetaFuente(f) {
  switch (String(f || '').toLowerCase()) {
    case 'manual':
      return 'Manual (Gobierna API)';
    case 'bcv':
      return 'BCV (API)';
    case 'binance_p2p':
    case 'binance':
      return 'Binance P2P (API)';
    default:
      return f || 'API';
  }
}

export default function HistorialTasasModal({ open, onClose, tasasActivas, onTasasActualizadas, pestanaInicial = 'tasas' }) {
  const { role } = useAuth();
  const toast = useToast();
  const puedeEditar = ['admin', 'contador'].includes(role);

  const [tab, setTab] = useState(pestanaInicial);
  const [tasas, setTasas] = useState(tasasActivas || null);
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [refrescando, setRefrescando] = useState(false);
  const [reporte, setReporte] = useState(false);
  const [diasColapsados, setDiasColapsados] = useState(() => new Set());

  const alternarDia = (dia) => {
    setDiasColapsados((anteriores) => {
      const siguientes = new Set(anteriores);
      if (siguientes.has(dia)) siguientes.delete(dia);
      else siguientes.add(dia);
      return siguientes;
    });
  };

  // Filtros de búsqueda por fecha y moneda
  const [filtros, setFiltros] = useState({ fecha: '', desde: '', hasta: '', moneda: '' });

  // Editor de tasa manual (gobierna sobre la API)
  const [mFecha, setMFecha] = useState(() => hoyVE());
  const [mMoneda, setMMoneda] = useState('USD');
  const [mTasa, setMTasa] = useState('');

  useEffect(() => {
    if (open) {
      setTab(pestanaInicial);
      if (tasasActivas) setTasas(tasasActivas);
    } else setReporte(false);
  }, [open, pestanaInicial, tasasActivas]);

  const cargarHistorial = useCallback(async () => {
    if (!open) return;
    setCargando(true);
    try {
      const [hist, activas] = await Promise.all([
        api.listarHistorialTasas(filtros),
        api.obtenerTasas(),
      ]);
      setFilas(Array.isArray(hist) ? hist : []);
      if (activas) {
        setTasas(activas);
        onTasasActualizadas?.(activas);
      }
    } catch (err) {
      toast.error('No se pudo cargar el historial de tasas', err.message);
    } finally {
      setCargando(false);
    }
  }, [open, filtros, onTasasActualizadas, toast]);

  useEffect(() => {
    if (open && tab === 'tasas') {
      cargarHistorial();
    }
  }, [open, tab, cargarHistorial]);

  useRealtimeRecarga(cargarHistorial, {
    tablas: ['ajustes_sistema'], enabled: open,
    filtro: ({ nuevo, anterior }) => (nuevo?.clave || anterior?.clave) === 'tasas_historial_v1',
  });

  const guardarManual = async () => {
    const val = Number(mTasa);
    if (!Number.isFinite(val) || val <= 0) {
      toast.warning('Indica un valor numérico de tasa válido mayor a cero.');
      return;
    }
    setGuardando(true);
    try {
      const res = await api.guardarTasaManual({
        fecha: mFecha || hoyVE(),
        moneda: mMoneda,
        tasa: val,
      });
      if (res?.activas) {
        setTasas(res.activas);
        onTasasActualizadas?.(res.activas);
      }
      setMTasa('');
      toast.success(
        'Tasa manual guardada',
        `${etiquetaMoneda(mMoneda)} para ${fmtFecha(mFecha)}: ${fmtBs(val)} (gobierna sobre la API).`,
      );
      await cargarHistorial();
    } catch (err) {
      toast.error('No se pudo guardar la tasa manual', err.message);
    } finally {
      setGuardando(false);
    }
  };

  const volverAApi = async (fila) => {
    setGuardando(true);
    try {
      const res = await api.eliminarTasaManual({ fecha: fila.fecha, moneda: fila.moneda });
      if (res?.activas) {
        setTasas(res.activas);
        onTasasActualizadas?.(res.activas);
      }
      toast.success('Restaurada a API', `${etiquetaMoneda(fila.moneda)} (${fmtFecha(fila.fecha)}) volvió al valor automático de la API.`);
      await cargarHistorial();
    } catch (err) {
      toast.error('No se pudo quitar la tasa manual', err.message);
    } finally {
      setGuardando(false);
    }
  };

  const refrescarDesdeApi = async () => {
    setRefrescando(true);
    try {
      const nuevas = await api.refrescarTasas();
      if (nuevas) {
        setTasas(nuevas);
        onTasasActualizadas?.(nuevas);
      }
      toast.success('Tasas actualizadas desde la API', 'Las tasas editadas manualmente se mantuvieron con prioridad.');
      await cargarHistorial();
    } catch (err) {
      toast.error('No se pudieron actualizar las tasas', err.message);
    } finally {
      setRefrescando(false);
    }
  };

  const cargarEnEditor = (fila) => {
    setMFecha(fila.fecha);
    setMMoneda(fila.moneda);
    setMTasa(String(fila.tasa ?? ''));
  };

  const proximoHabil = proximoDiaHabilBancario(hoyVE());

  if (open && reporte) return <ExportarModuloModal archivo="tasas" ambitos={[]} cargarAmbitos={reporteTasas} onClose={() => setReporte(false)} />;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tab === 'calculadora' ? 'Calculadora y conversión' : tab === 'tasas' ? 'Historial y Control de Tasas' : 'Calendario Bancario (SUDEBAN)'}
      size="xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cerrar
          </Button>
          {tab === 'tasas' && <Button variant="outline" size="sm" onClick={() => setReporte(true)}>Reporte</Button>}
          {tab === 'tasas' && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={RefreshCw}
              loading={refrescando}
              onClick={refrescarDesdeApi}
            >
              Actualizar desde API
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Pestañas: Tasas vs Calendario SUDEBAN */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setTab('tasas')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'tasas'
                ? 'bg-[#ff8a00] text-black shadow'
                : 'border border-slate-800 bg-[#141821] text-slate-300 hover:text-white'
            }`}
          >
            <DollarSign className="h-4 w-4" />
            Historial y Edición de Tasas
          </button>
          <button
            type="button"
            onClick={() => setTab('calendario')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === 'calendario'
                ? 'bg-[#ff8a00] text-black shadow'
                : 'border border-slate-800 bg-[#141821] text-slate-300 hover:text-white'
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            Calendario Bancario (SUDEBAN)
            {tasas?.esBancario && (
              <span className="rounded bg-amber-500/25 border border-amber-500/50 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                Bancario
              </span>
            )}
          </button>
          <Button size="sm" variant={tab === 'calculadora' ? 'primary' : 'outline'}
            aria-pressed={tab === 'calculadora'} onClick={() => setTab('calculadora')}>Calculadora</Button>
        </div>

        {tab === 'calculadora' ? <CalculadoraTasas tasas={tasas} /> : tab === 'calendario' ? (
          <CalendarioBancarioView fechaHoy={tasas?.fecha || hoyVE()} />
        ) : (
          <div className="space-y-4">
            {/* Banner si hoy es día bancario / feriado SUDEBAN */}
            {tasas?.esBancario && (
              <div className="flex items-start gap-3 rounded-xl border border-amber-500/50 bg-amber-500/15 p-3">
                <Landmark className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-200">
                  <span className="font-black text-amber-300 uppercase">
                    Día Bancario SUDEBAN ({tasas.motivoBancario || 'No hábil'}):
                  </span>{' '}
                  Los bancos no operan hoy. La fecha valor oficial BCV corresponde al{' '}
                  <strong className="text-white">{tasas.diaEfectivoNombre} {fmtFecha(tasas.fecha_valor)}</strong>.
                </div>
              </div>
            )}

            {/* Tarjetas de tasas activas */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-[#141821] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-slate-400">BCV Dólar ($)</span>
                  {tasas?.fuente_usd === 'manual' && (
                    <span className="rounded bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                      MANUAL
                    </span>
                  )}
                </div>
                <p className="mt-1 text-lg font-black font-mono text-white">{fmtBs(tasas?.bcv_usd)}</p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#141821] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-slate-400">BCV Euro (€)</span>
                  {tasas?.fuente_eur === 'manual' && (
                    <span className="rounded bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                      MANUAL
                    </span>
                  )}
                </div>
                <p className="mt-1 text-lg font-black font-mono text-[#ffd54a]">{fmtBs(tasas?.bcv_eur)}</p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#141821] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-slate-400">Binance P2P</span>
                  {tasas?.fuente_binance === 'manual' && (
                    <span className="rounded bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 text-[9px] font-black text-amber-300">
                      MANUAL
                    </span>
                  )}
                </div>
                <p className="mt-1 text-lg font-black font-mono text-amber-400">{fmtBs(tasas?.pmp_binance)}</p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#141821] p-3">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Fecha Valor BCV</span>
                <p className="mt-1 text-sm font-black font-mono text-slate-100">
                  {fmtFecha(tasas?.fecha_valor || tasas?.fecha)}
                </p>
                <span className="text-[10px] text-slate-400">
                  {tasas?.esBancario ? `🏛 ${tasas.motivoBancario}` : 'Día hábil bancario'}
                </span>
              </div>
            </div>

            {/* Panel de Edición Manual (gobierna sobre la API) */}
            {puedeEditar && (
              <div className="rounded-xl border border-[#ff8a00]/35 bg-[#ff8a00]/5 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-[#ff8a00] flex items-center gap-1.5">
                    <Pencil className="h-3.5 w-3.5" />
                    Editar / Registrar Tasa Manual
                  </span>
                  <span className="rounded-full bg-amber-500/20 border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                    Gobierna sobre la API
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
                  <div className="sm:col-span-4 space-y-1">
                    <label className="text-[11px] font-bold text-slate-300 block">Fecha</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={mFecha}
                        onChange={(e) => setMFecha(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-[#ff8a00] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setMFecha(hoyVE())}
                        className={`shrink-0 rounded-lg px-2 py-2 text-[11px] font-bold ${
                          mFecha === hoyVE() ? 'bg-[#ff8a00] text-black' : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        Hoy
                      </button>
                      <button
                        type="button"
                        onClick={() => setMFecha(proximoHabil)}
                        title={`Próximo día hábil bancario (${fmtFecha(proximoHabil)})`}
                        className={`shrink-0 rounded-lg px-2 py-2 text-[11px] font-bold ${
                          mFecha === proximoHabil ? 'bg-[#ff8a00] text-black' : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        Próx. hábil
                      </button>
                    </div>
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-[11px] font-bold text-slate-300 block">Moneda</label>
                    <SelectorBuscable nombre="monedas de la tasa"
                      value={mMoneda}
                      onChange={(e) => setMMoneda(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-100 focus:border-[#ff8a00] focus:outline-none"
                    >
                      <option value="USD">USD (BCV)</option>
                      <option value="EUR">EUR (BCV)</option>
                      <option value="USDT">USDT (Binance P2P)</option>
                    </SelectorBuscable>
                  </div>

                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-[11px] font-bold text-slate-300 block">Tasa (Bs.)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={mTasa}
                      onChange={(e) => setMTasa(e.target.value)}
                      placeholder="Ej. 925.50"
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-mono text-slate-100 focus:border-[#ff8a00] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <Button
                      variant="primary"
                      size="sm"
                      fullWidth
                      leftIcon={Save}
                      loading={guardando}
                      onClick={guardarManual}
                    >
                      Guardar
                    </Button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  Cualquier tasa editada manualmente prevalece automáticamente sobre la consulta de la API para esa fecha y moneda.
                </p>
              </div>
            )}

            {/* Filtros de búsqueda por fecha */}
            <div className="space-y-2.5 rounded-xl border border-slate-800 bg-[#141821] p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  ['hoy', 'Hoy'],
                  ['ayer', 'Ayer'],
                  ['7d', '7 días'],
                  ['30d', '30 días'],
                  ['mes', 'Este mes'],
                  ['mespasado', 'Mes pasado'],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFiltros((f) => ({ ...f, ...rangoPreset(k) }))}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:border-[#ff8a00] hover:text-white transition"
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4 items-end">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Fecha exacta</label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                    <input
                      type="date"
                      value={filtros.fecha}
                      onChange={(e) => setFiltros((f) => ({ ...f, fecha: e.target.value, fechaAprox: '', desde: '', hasta: '' }))}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-8 pr-2 py-1.5 text-xs text-slate-100 focus:border-[#ff8a00] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Fecha aproximada (±3 días)</label>
                  <input
                    type="date"
                    value={filtros.fechaAprox || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) {
                        setFiltros((f) => ({ ...f, fechaAprox: '', desde: '', hasta: '' }));
                        return;
                      }
                      const base = new Date(`${val}T12:00:00Z`);
                      const d = new Date(base.getTime() - 3 * 86_400_000).toISOString().slice(0, 10);
                      const h = new Date(base.getTime() + 3 * 86_400_000).toISOString().slice(0, 10);
                      setFiltros((f) => ({ ...f, fecha: '', fechaAprox: val, desde: d, hasta: h }));
                    }}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-[#ff8a00] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Desde</label>
                  <input
                    type="date"
                    value={filtros.desde}
                    onChange={(e) => setFiltros((f) => ({ ...f, fecha: '', desde: e.target.value }))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-[#ff8a00] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Hasta</label>
                  <input
                    type="date"
                    value={filtros.hasta}
                    onChange={(e) => setFiltros((f) => ({ ...f, fecha: '', hasta: e.target.value }))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-[#ff8a00] focus:outline-none"
                  />
                </div>
                <div className="flex items-end gap-1.5">
                  <div className="flex-1">
                    <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Moneda</label>
                    <SelectorBuscable nombre="monedas del historial"
                      value={filtros.moneda}
                      onChange={(e) => setFiltros((f) => ({ ...f, moneda: e.target.value }))}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 focus:border-[#ff8a00] focus:outline-none"
                    >
                      <option value="">Todas</option>
                      <option value="USD">USD (BCV)</option>
                      <option value="EUR">EUR (BCV)</option>
                      <option value="USDT">USDT (Binance)</option>
                    </SelectorBuscable>
                  </div>
                  {(filtros.fecha || filtros.fechaAprox || filtros.desde || filtros.hasta || filtros.moneda) && (
                    <button
                      type="button"
                      onClick={() => setFiltros({ fecha: '', fechaAprox: '', desde: '', hasta: '', moneda: '' })}
                      title="Limpiar filtros"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-300 hover:border-[#ff8a00] hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Tabla de Historial */}
            <div className="max-h-[340px] overflow-y-auto rounded-xl border border-slate-800 bg-[#0e1118]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#161a23] text-[11px] uppercase text-slate-400">
                  <tr>
                    <th className="p-2.5">Fecha</th>
                    <th className="p-2.5">Moneda</th>
                    <th className="p-2.5 text-right">Tasa (Bs.)</th>
                    <th className="p-2.5">Fuente</th>
                    {puedeEditar && <th className="p-2.5 text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody>
                  {cargando ? (
                    <tr>
                      <td colSpan={puedeEditar ? 5 : 4} className="p-6 text-center text-slate-400">
                        Cargando historial de tasas…
                      </td>
                    </tr>
                  ) : filas.length === 0 ? (
                    <tr>
                      <td colSpan={puedeEditar ? 5 : 4} className="p-6 text-center text-slate-400">
                        No hay tasas registradas para la fecha seleccionada.
                      </td>
                    </tr>
                  ) : (
                    Object.entries(
                      filas.reduce((acc, fila) => {
                        const dia = String(fila.fecha || '').slice(0, 10);
                        if (!acc[dia]) acc[dia] = [];
                        acc[dia].push(fila);
                        return acc;
                      }, {}),
                    ).map(([dia, grupoDia]) => (
                      <React.Fragment key={dia}>
                        <tr className="border-t border-slate-700/80 bg-[#1a202c]">
                          <td colSpan={puedeEditar ? 5 : 4} className="p-0">
                            <button
                              type="button"
                              aria-expanded={!diasColapsados.has(dia)}
                              onClick={() => alternarDia(dia)}
                              className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11px] font-bold text-[#ffd07a] hover:bg-slate-700/40 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-400"
                            >
                              <span><span aria-hidden="true">📅 </span>{diaSemanaNombre(dia)} {fmtFecha(dia)} · {grupoDia.length} {grupoDia.length === 1 ? 'tasa' : 'tasas'}</span>
                              <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 ${diasColapsados.has(dia) ? '-rotate-90' : ''}`} />
                            </button>
                          </td>
                        </tr>
                        {!diasColapsados.has(dia) && grupoDia.map((fila) => {
                          const esManual = fila.fuente === 'manual';
                          return (
                            <tr key={fila.id || `${fila.fecha}-${fila.moneda}`} className="border-t border-slate-800/80 hover:bg-slate-800/30">
                              <td className="p-2.5 font-mono text-slate-200 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span>{fmtFecha(fila.fecha)}</span>
                                  {fila.esBancario && (
                                    <span
                                      title={fila.motivoBancario || 'Día bancario SUDEBAN'}
                                      className="rounded bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 text-[9px] font-bold text-amber-300"
                                    >
                                      🏛 Bancario
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="p-2.5 font-bold text-white whitespace-nowrap">{etiquetaMoneda(fila.moneda)}</td>
                              <td className="p-2.5 text-right font-mono font-bold text-emerald-400 whitespace-nowrap">
                                {fmtBs(fila.tasa)}
                              </td>
                              <td className="p-2.5 whitespace-nowrap">
                                <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                  esManual
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                : 'bg-slate-800 text-slate-300 border border-slate-700'
                            }`}>
                              {etiquetaFuente(fila.fuente)}
                            </span>
                          </td>
                          {puedeEditar && (
                            <td className="p-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => cargarEnEditor(fila)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-200 hover:border-[#ff8a00] hover:text-[#ffd54a] transition"
                                  title="Editar esta tasa"
                                >
                                  <Pencil className="h-3 w-3" />
                                  Editar
                                </button>
                                {esManual && (
                                  <button
                                    type="button"
                                    disabled={guardando}
                                    onClick={() => volverAApi(fila)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-400 hover:border-rose-400 hover:text-rose-300 transition"
                                    title="Quitar edición manual y volver al valor de la API"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    API
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                      </React.Fragment>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

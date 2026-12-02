import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Copy, FileSpreadsheet, FileText, MessageCircle, Search, Table2 } from 'lucide-react';
import { Button, Input, Modal, useToast } from '../components/ui.jsx';
import VistaPreviaPdf from '../components/VistaPreviaPdf.jsx';
import VistaPreviaExcel from './VistaPreviaExcel.tsx';
import type { DocumentoExcel } from './VistaPreviaExcel.tsx';
import { descargarArchivo } from '../lib/reportes.js';
import { mensajeReporteWhatsApp } from '../lib/reporteWhatsApp.js';
import VistaPreviaReporte, { FILAS_PREVIA } from './VistaPreviaReporte.tsx';
import { atajosFecha, columnasDe, gruposDe, hoyReporte, moldearReporte, opcionesDe, ordenesDe, preferenciasSeguras } from './reporteModuloMoldeable.ts';
import { esErrorCargaReporte, exportarCSV, exportarPDF } from './exportarModulo.ts';
import type { Ambito, Filtros, Preferencias } from './reporteModuloMoldeable.ts';

interface Props {
  archivo: string;
  ambitos: Ambito[];
  cargarAmbitos?: (signal: AbortSignal) => Promise<Ambito[]>;
  onClose: () => void;
  deshabilitado?: boolean;
  extraSeccion?: React.ReactNode;
  presentacionInicial?: Preferencias['presentacion'];
}

const VACIOS: Filtros = { desde: '', hasta: '', valores: {} };
const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');

const PILL_BASE = 'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer';
const PILL_ACTIVA = 'bg-[#ff8a00] text-black font-bold shadow-md shadow-[#ff8a00]/20';
const PILL_INACTIVA = 'border border-slate-700/80 bg-[#1c212b] text-slate-300 hover:border-slate-500 hover:text-white';
const BLOQUE_CARD = 'space-y-2.5 rounded-2xl border border-slate-800 bg-[#141820] p-3.5';

export default function ExportarModuloModal({ archivo, ambitos, cargarAmbitos, onClose, deshabilitado, extraSeccion, presentacionInicial }: Props) {
  const toast = useToast();
  const [fuentes, setFuentes] = useState<Ambito[] | null>(null);
  const [error, setError] = useState('');
  const [reintento, setReintento] = useState(0);
  const [ambitoId, setAmbitoId] = useState('');
  const [preferencias, setPreferencias] = useState<{ clave: string; valores: Preferencias }>();
  const [filtros, setFiltros] = useState<Filtros>(VACIOS);
  const [filtroTab, setFiltroTab] = useState('');
  const [busquedaFiltro, setBusquedaFiltro] = useState('');
  const [pagina, setPagina] = useState(1);
  const [procesando, setProcesando] = useState(false);
  const [pdf, setPdf] = useState<null | { pdf: Awaited<ReturnType<typeof exportarPDF>>; archivo: string }>(null);
  const [excel, setExcel] = useState<DocumentoExcel | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => {
    if (!cargarAmbitos) return;
    const consulta = new AbortController();
    setFuentes(null);
    setError('');
    cargarAmbitos(consulta.signal).then((datos) => {
      if (!consulta.signal.aborted) setFuentes(datos);
    }, (err: unknown) => {
      if (!consulta.signal.aborted) setError(err instanceof Error ? err.message : 'No se pudo consultar el módulo.');
    });
    return () => consulta.abort();
  }, [cargarAmbitos, reintento]);

  const lista = cargarAmbitos ? fuentes ?? [] : ambitos;
  const ambito = lista.find(({ id }) => id === ambitoId) ?? lista[0];
  const esReportePermisos = ambito?.id === 'descansos-y-permisos' || Boolean(ambito?.id.startsWith('permiso-'));
  const esResumenDescansos = ambito?.id === 'resumen-descansos';
  const soloCopiarMensaje = esReportePermisos || esResumenDescansos;
  const clave = `escoltas.reportes.${archivo}.${ambito?.id}.v1`;
  const p = useMemo(() => {
    if (!ambito) return null;
    if (preferencias?.clave === clave) return preferencias.valores;
    const inicial = { presentacion: presentacionInicial };
    try { return preferenciasSeguras(ambito, JSON.parse(localStorage.getItem(clave) ?? 'null') ?? inicial); }
    catch { return preferenciasSeguras(ambito, inicial); }
  }, [ambito, clave, preferencias, presentacionInicial]);
  const filtrosDisponibles = useMemo(() => ambito ? opcionesDe(ambito) : [], [ambito]);
  const tabActiva = filtrosDisponibles.find((f) => f.nombre === filtroTab)?.nombre ?? filtrosDisponibles[0]?.nombre ?? '';
  const filtroActual = filtrosDisponibles.find((f) => f.nombre === tabActiva);
  const opcionesVisiblesFiltro = useMemo(() => {
    if (!filtroActual) return [];
    const q = normalizar(busquedaFiltro.trim());
    return q ? filtroActual.opciones.filter(([v]) => normalizar(v).includes(q)) : filtroActual.opciones;
  }, [filtroActual, busquedaFiltro]);

  const modelo = useMemo(() => ambito && p ? moldearReporte(ambito, filtros, p) : null, [ambito, filtros, p]);
  const rangoInvalido = Boolean(filtros.desde && filtros.hasta && filtros.desde > filtros.hasta);
  const paginas = Math.max(1, Math.ceil((modelo?.filas.length ?? 0) / FILAS_PREVIA));
  const paginaActual = Math.min(pagina, paginas);

  const configurar = (cambio: Partial<Preferencias>) => {
    if (!ambito || !p) return;
    const valores = preferenciasSeguras(ambito, { ...p, ...cambio });
    setPreferencias({ clave, valores });
    try { localStorage.setItem(clave, JSON.stringify(valores)); } catch { /* ajustes para esta sesión */ }
    setPagina(1);
  };

  const aplicar = (nuevos: Filtros) => { setFiltros(nuevos); setPagina(1); };

  const exportar = async (formato: 'pdf' | 'xlsx' | 'csv') => {
    if (!modelo || !p || !ambito || procesando || rangoInvalido) return;
    const nombre = `${ambito.id}-${hoyReporte()}.${formato}`;
    setProcesando(true);
    try {
      if (formato === 'pdf') setPdf({ pdf: await exportarPDF(ambito.titulo, modelo, p), archivo: nombre });
      else if (formato === 'xlsx') setExcel({ titulo: ambito.titulo, modelo, archivo: nombre });
      else descargarArchivo(exportarCSV(modelo), 'text/csv;charset=utf-8', nombre);
    } catch (err) {
      toast.error('No se pudo generar el reporte', esErrorCargaReporte(err)
        ? 'Actualiza la página para cargar el exportador y vuelve a intentar.'
        : err instanceof Error ? err.message : undefined);
    } finally { setProcesando(false); }
  };

  if (pdf) return <VistaPreviaPdf documento={pdf} onClose={() => setPdf(null)} />;
  if (excel) return <VistaPreviaExcel documento={excel} onClose={() => setExcel(null)} />;
  const listo = !deshabilitado && !rangoInvalido && Boolean(modelo?.filas.length);
  const grupos = ambito ? gruposDe(ambito) : [];
  const ordenes = ambito && p ? ordenesDe(ambito, p.grupo) : [];
  const columnasDisp = ambito && p ? columnasDe(ambito, p.grupo) : [];

  return (
    <Modal open title={ambito ? 'Reporte de ' + ambito.titulo : 'Reporte'} size="xl"
      onClose={() => { if (!procesando) onClose(); }}
      footer={mensaje === null && (
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="text-xs text-slate-400">
            {procesando
              ? <span role="status" className="text-[#ffd07a] font-semibold">Generando archivo…</span>
              : listo ? <span>{modelo?.filas.length ?? 0} fila(s) listas para exportar</span> : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="ghost" disabled={procesando} onClick={onClose}>Cerrar</Button>
            <Button size="sm" variant="outline" leftIcon={Table2} disabled={!listo || procesando} onClick={() => exportar('csv')}>CSV</Button>
            <Button size="sm" variant="outline" leftIcon={FileSpreadsheet} disabled={!listo || procesando} onClick={() => exportar('xlsx')}>Excel</Button>
            <Button size="sm" variant="outline" leftIcon={MessageCircle} disabled={!listo || procesando}
              onClick={() => modelo && ambito && setMensaje(mensajeReporteWhatsApp({ titulo: ambito.titulo,
                columnas: esResumenDescansos ? modelo.columnas : ambito.columnas,
                filas: esResumenDescansos ? modelo.filas : modelo.filasFuente, indicadores: modelo.kpis,
                filtros: modelo.filtros, fecha: hoyReporte(), columnasDetalle: modelo.columnas,
                esReportePermisos, esResumenDescansos }))}>
              WhatsApp
            </Button>
            <Button size="sm" variant="primary" leftIcon={FileText} disabled={!listo || procesando} onClick={() => exportar('pdf')}>
              PDF
            </Button>
          </div>
        </div>
      )}>
      {error ? <div className="space-y-2"><p role="alert">{error}</p>
        <Button variant="outline" onClick={() => setReintento(reintento + 1)}>Reintentar</Button></div>
        : cargarAmbitos && fuentes === null || deshabilitado ? <p role="status">Cargando datos del reporte…</p>
        : !modelo || !ambito || !p ? <p role="status">No hay ámbitos disponibles para este reporte.</p>
        : mensaje !== null ? <div className="space-y-3">
          <Button size="sm" variant="outline" leftIcon={ArrowLeft} onClick={() => setMensaje(null)}>Volver al reporte</Button>
          <textarea aria-label="Mensaje para WhatsApp" rows={11} value={mensaje} onChange={(e) => setMensaje(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm text-slate-100" />
          <div className="flex flex-wrap gap-2">
            {!soloCopiarMensaje && (
              <Button variant="success" disabled={!mensaje.trim()}
                onClick={() => window.open('https://wa.me/?text=' + encodeURIComponent(mensaje.trim()), '_blank', 'noopener,noreferrer')}>Compartir por WhatsApp</Button>
            )}
            <Button variant="outline" leftIcon={Copy} onClick={() => navigator.clipboard.writeText(mensaje.trim())
              .then(() => toast.success('Mensaje copiado')).catch(() => toast.error('No se pudo copiar el mensaje'))}>{soloCopiarMensaje ? 'Copiar mensaje' : 'Copiar'}</Button>
          </div>
        </div> : <div className="space-y-3.5">
          {extraSeccion}
          {ambito.aviso && <p role="status" className="text-sm text-amber-300">{ambito.aviso}</p>}

          {/* 🎯 Ámbito del reporte */}
          <div className={BLOQUE_CARD}>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-300">🎯 Ámbito del reporte</p>
            <div className="flex flex-wrap gap-2">
              {lista.map(({ id, titulo }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => { setAmbitoId(id); setFiltroTab(''); setBusquedaFiltro(''); aplicar(VACIOS); }}
                  className={`${PILL_BASE} ${ambito.id === id ? PILL_ACTIVA : PILL_INACTIVA}`}
                >
                  {titulo}
                </button>
              ))}
            </div>
          </div>

          {/* 📅 Rango de Fechas */}
          {ambito.fecha && (
            <div className={BLOQUE_CARD}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-300">📅 Rango de Fechas</p>
                <div className="flex flex-wrap gap-1.5">
                  {atajosFecha().map(([texto, desde, hasta]) => {
                    const activo = filtros.desde === desde && filtros.hasta === hasta;
                    return (
                      <button
                        key={texto}
                        type="button"
                        onClick={() => aplicar({ ...filtros, desde, hasta })}
                        className={`${PILL_BASE} ${activo ? PILL_ACTIVA : PILL_INACTIVA}`}
                      >
                        {texto}
                      </button>
                    );
                  })}
                  {(filtros.desde || filtros.hasta) && (
                    <button
                      type="button"
                      onClick={() => aplicar({ ...filtros, desde: '', hasta: '' })}
                      className={`${PILL_BASE} ${PILL_INACTIVA}`}
                    >
                      Sin rango
                    </button>
                  )}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Desde" type="date" value={filtros.desde} max={filtros.hasta || undefined}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => aplicar({ ...filtros, desde: e.target.value })} />
                <Input label="Hasta" type="date" value={filtros.hasta} min={filtros.desde || undefined}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => aplicar({ ...filtros, hasta: e.target.value })} />
              </div>
            </div>
          )}

          {/* 🧩 Formato y Orientación */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className={BLOQUE_CARD}>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-300">🧩 Presentación</p>
              <div className="flex flex-wrap gap-2">
                {([['tabla', 'Tabla'], ['fichas', 'Fichas']] as const).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => configurar({ presentacion: val })}
                    className={`${PILL_BASE} ${p.presentacion === val ? PILL_ACTIVA : PILL_INACTIVA}`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className={BLOQUE_CARD}>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-300">📄 Orientación PDF</p>
              <div className="flex flex-wrap gap-2">
                {([['auto', 'Automática'], ['portrait', 'Vertical'], ['landscape', 'Horizontal']] as const).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => configurar({ orientacion: val })}
                    className={`${PILL_BASE} ${p.orientacion === val ? PILL_ACTIVA : PILL_INACTIVA}`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 🎯 Dimensión del listado (Agrupar por) + Orden */}
          <div className={BLOQUE_CARD}>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-300">🎯 Dimensión del listado (Agrupar por)</p>
            <div className="flex flex-wrap gap-2">
              {grupos.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => configurar({ grupo: g, columnas: [] })}
                  className={`${PILL_BASE} ${p.grupo === g ? PILL_ACTIVA : PILL_INACTIVA}`}
                >
                  {g === 'Detalle' ? 'Detallado' : `Por ${g}`}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Ordenar por:</span>
              {ordenes.map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => configurar({ ordenar: o })}
                  className={`${PILL_BASE} ${p.ordenar === o ? PILL_ACTIVA : PILL_INACTIVA}`}
                >
                  {o}
                </button>
              ))}
              <button
                type="button"
                onClick={() => configurar({ direccion: p.direccion === 'asc' ? 'desc' : 'asc' })}
                className={`${PILL_BASE} ${PILL_INACTIVA} ml-auto`}
                title="Cambiar dirección de orden"
              >
                {p.direccion === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-[#ff8a00]" /> : <ArrowDown className="h-3.5 w-3.5 text-[#ff8a00]" />}
                {p.direccion === 'asc' ? 'Ascendente' : 'Descendente'}
              </button>
            </div>
          </div>

          {/* 🔍 Filtros por pestañas */}
          {filtrosDisponibles.length > 0 && (
            <div className={BLOQUE_CARD}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  🔍 Filtros {modelo.filtros.length > 0 ? `(${modelo.filtros.length} activos)` : ''}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {filtroActual && (filtros.valores[filtroActual.nombre]?.length ?? 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => aplicar({ ...filtros, valores: { ...filtros.valores, [filtroActual.nombre]: [] } })}
                      className={`${PILL_BASE} ${PILL_INACTIVA}`}
                    >
                      Todos en {filtroActual.nombre}
                    </button>
                  )}
                  {(Boolean(filtros.desde || filtros.hasta) || modelo.filtros.length > 0) && (
                    <button
                      type="button"
                      onClick={() => { setBusquedaFiltro(''); aplicar(VACIOS); }}
                      className={`${PILL_BASE} border border-rose-500/40 bg-rose-950/30 text-rose-200 hover:bg-rose-950/60`}
                    >
                      Limpiar todo
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {filtrosDisponibles.map(({ nombre }) => {
                  const selCount = filtros.valores[nombre]?.length ?? 0;
                  const activo = tabActiva === nombre;
                  return (
                    <button
                      key={nombre}
                      type="button"
                      onClick={() => { setFiltroTab(nombre); setBusquedaFiltro(''); }}
                      className={`${PILL_BASE} ${activo ? PILL_ACTIVA : PILL_INACTIVA}`}
                    >
                      {nombre} {selCount > 0 ? `(${selCount})` : ''}
                    </button>
                  );
                })}
              </div>

              {filtroActual && (
                <div className="space-y-2 border-t border-slate-800/80 pt-2.5">
                  {filtroActual.opciones.length > 6 && (
                    <div className="relative max-w-xs">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <input
                        type="search"
                        value={busquedaFiltro}
                        onChange={(e) => setBusquedaFiltro(e.target.value)}
                        placeholder={`Buscar en ${filtroActual.nombre}…`}
                        className="min-h-8 w-full rounded-lg border border-slate-700 bg-slate-900 pl-8 pr-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#ff8a00] focus:outline-none"
                      />
                    </div>
                  )}
                  <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                    {opcionesVisiblesFiltro.length === 0 && (
                      <p className="text-xs text-slate-400">Sin valores coincidentes.</p>
                    )}
                    {opcionesVisiblesFiltro.map(([valor, cantidad]) => {
                      const seleccion = filtros.valores[filtroActual.nombre] ?? [];
                      const marcado = seleccion.includes(valor);
                      return (
                        <button
                          key={valor}
                          type="button"
                          onClick={() => aplicar({
                            ...filtros,
                            valores: {
                              ...filtros.valores,
                              [filtroActual.nombre]: marcado
                                ? seleccion.filter((v) => v !== valor)
                                : [...seleccion, valor],
                            },
                          })}
                          className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                            marcado
                              ? 'border-[#ff8a00] bg-[#ff8a00]/20 font-semibold text-[#ffd07a]'
                              : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {valor} <span className="opacity-70">({cantidad})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 📋 Columnas */}
          <div className={BLOQUE_CARD}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                📋 Columnas ({p.columnas.length} de {columnasDisp.length})
              </p>
              <button
                type="button"
                onClick={() => configurar({ columnas: [] })}
                className={`${PILL_BASE} ${PILL_INACTIVA}`}
              >
                Restaurar predeterminadas
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {columnasDisp.map((valor) => {
                const incluida = p.columnas.includes(valor);
                const unica = p.columnas.length === 1 && incluida;
                return (
                  <button
                    key={valor}
                    type="button"
                    disabled={unica}
                    onClick={() => configurar({
                      columnas: columnasDisp.filter((c) => (c === valor ? !incluida : p.columnas.includes(c))),
                    })}
                    className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                      incluida
                        ? 'border-[#ff8a00]/60 bg-[#ff8a00]/15 font-semibold text-[#ffd07a]'
                        : 'border-slate-700/70 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                    } disabled:cursor-not-allowed disabled:opacity-50`}
                  >
                    {incluida ? '✓ ' : '+ '}{valor}
                  </button>
                );
              })}
            </div>
          </div>

          {rangoInvalido ? <p role="alert" className="text-sm font-semibold text-rose-400">Hasta debe ser igual o posterior a Desde.</p> :
            <VistaPreviaReporte modelo={modelo} presentacion={p.presentacion} pagina={paginaActual} />}
          {!rangoInvalido && paginas > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-slate-300">Página {paginaActual} de {paginas} · {modelo.filas.length} filas en la exportación</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={paginaActual <= 1} onClick={() => setPagina(paginaActual - 1)}>Anterior</Button>
                <Button size="sm" variant="outline" disabled={paginaActual >= paginas} onClick={() => setPagina(paginaActual + 1)}>Siguiente</Button>
              </div>
            </div>
          )}
        </div>}
    </Modal>
  );
}

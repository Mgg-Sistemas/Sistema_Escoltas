import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Copy, MessageCircle } from 'lucide-react';
import { Button, Input, Modal, Select, useToast } from '../components/ui.jsx';
import VistaPreviaPdf from '../components/VistaPreviaPdf.jsx';
import { descargarArchivo } from '../lib/reportes.js';
import { mensajeReporteWhatsApp } from '../lib/reporteWhatsApp.js';
import VistaPreviaReporte, { FILAS_PREVIA } from './VistaPreviaReporte.tsx';
import { atajosFecha, columnasDe, gruposDe, hoyReporte, moldearReporte, opcionesDe, ordenesDe, preferenciasSeguras } from './reporteModuloMoldeable.ts';
import type { Ambito, Filtros, Preferencias } from './reporteModuloMoldeable.ts';

interface Props {
  archivo: string;
  ambitos: Ambito[];
  cargarAmbitos?: (signal: AbortSignal) => Promise<Ambito[]>;
  onClose: () => void;
  deshabilitado?: boolean;
  extraSeccion?: React.ReactNode;
}
const VACIOS: Filtros = { desde: '', hasta: '', valores: {} };
const opciones = (valores: string[]) => valores.map((valor) => ({ value: valor, label: valor }));
const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es');

function ValoresFiltro({ nombre, opciones, seleccion, onChange }: {
  nombre: string;
  opciones: [string, number][];
  seleccion: string[];
  onChange: (valores: string[]) => void;
}) {
  const [busqueda, setBusqueda] = useState('');
  const termino = normalizar(busqueda.trim());
  const visibles = opciones.filter(([valor]) => normalizar(valor).includes(termino));
  return (
    <details className="rounded-lg border border-slate-700 p-2">
      <summary className="cursor-pointer">{nombre} {seleccion.length > 0 && '(' + seleccion.length + ')'}</summary>
      <input type="search" aria-label={'Buscar filtro de ' + nombre} placeholder="Buscar valores…"
        className="mt-2 w-full rounded-lg border border-slate-700 bg-transparent px-2 py-1 text-sm"
        value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      <Button size="sm" variant="ghost" onClick={() => { onChange([]); setBusqueda(''); }}>Todos</Button>
      <div className="max-h-44 space-y-1 overflow-auto">
        {visibles.length === 0 && <p className="text-sm text-slate-400">Sin coincidencias.</p>}
        {visibles.map(([valor, cantidad]) => <label key={valor} className="flex items-start gap-2 break-words text-sm">
          <input type="checkbox" className="mt-1" checked={seleccion.includes(valor)} onChange={() => onChange(seleccion.includes(valor)
            ? seleccion.filter((v) => v !== valor) : [...seleccion, valor])} />{valor} ({cantidad})
        </label>)}
      </div>
    </details>
  );
}

export default function ExportarModuloModal({ archivo, ambitos, cargarAmbitos, onClose, deshabilitado, extraSeccion }: Props) {
  const toast = useToast();
  const [fuentes, setFuentes] = useState<Ambito[] | null>(null);
  const [error, setError] = useState('');
  const [reintento, setReintento] = useState(0);
  const [ambitoId, setAmbitoId] = useState('');
  const [preferencias, setPreferencias] = useState<{ clave: string; valores: Preferencias }>();
  const [filtros, setFiltros] = useState<Filtros>(VACIOS);
  const [pagina, setPagina] = useState(1);
  const [procesando, setProcesando] = useState(false);
  const [pdf, setPdf] = useState<null | { pdf: Awaited<ReturnType<typeof import('./exportarModulo.ts')['exportarPDF']>>; archivo: string }>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => {
    if (!cargarAmbitos) return;
    const consulta = new AbortController();
    setFuentes(null);
    setError('');
    cargarAmbitos(consulta.signal).then((datos) => {
      if (!consulta.signal.aborted) setFuentes(datos);
    }, (error: unknown) => {
      if (!consulta.signal.aborted) setError(error instanceof Error ? error.message : 'No se pudo consultar el módulo.');
    });
    return () => consulta.abort();
  }, [cargarAmbitos, reintento]);

  const lista = cargarAmbitos ? fuentes ?? [] : ambitos;
  const ambito = lista.find(({ id }) => id === ambitoId) ?? lista[0];
  const clave = `escoltas.reportes.${archivo}.${ambito?.id}.v1`;
  const p = useMemo(() => {
    if (!ambito) return null;
    if (preferencias?.clave === clave) return preferencias.valores;
    try { return preferenciasSeguras(ambito, JSON.parse(localStorage.getItem(clave) ?? 'null')); }
    catch { return preferenciasSeguras(ambito); }
  }, [ambito, clave, preferencias]);
  const filtrosDisponibles = useMemo(() => ambito ? opcionesDe(ambito) : [], [ambito]);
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
      const { exportarPDF, exportarExcel, exportarCSV } = await import('./exportarModulo.ts');
      if (formato === 'pdf') setPdf({ pdf: await exportarPDF(ambito.titulo, modelo, p), archivo: nombre });
      else if (formato === 'xlsx') descargarArchivo(await exportarExcel(ambito.titulo, modelo),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', nombre);
      else descargarArchivo(exportarCSV(modelo), 'text/csv;charset=utf-8', nombre);
    } catch (error) {
      toast.error('No se pudo generar el reporte', error instanceof Error ? error.message : undefined);
    } finally { setProcesando(false); }
  };

  if (pdf) return <VistaPreviaPdf documento={pdf} onClose={() => setPdf(null)} />;
  const listo = !deshabilitado && !rangoInvalido && Boolean(modelo?.filas.length);
  return (
    <Modal open title={ambito ? 'Reporte de ' + ambito.titulo : 'Reporte'} size="xl"
      onClose={() => { if (!procesando) onClose(); }}
      footer={mensaje === null && <div className="flex flex-wrap gap-2">
        {([['pdf', 'Ver PDF'], ['xlsx', 'Excel'], ['csv', 'CSV']] as const).map(([formato, nombre]) =>
          <Button key={formato} size="sm" variant={formato === 'pdf' ? 'primary' : 'outline'}
            disabled={!listo || procesando} onClick={() => exportar(formato)}>{nombre}</Button>)}
        <Button size="sm" variant="outline" leftIcon={MessageCircle} disabled={!listo || procesando}
          onClick={() => modelo && setMensaje(mensajeReporteWhatsApp({ titulo: ambito?.titulo,
            columnas: modelo.columnas, filas: modelo.filas, indicadores: modelo.kpis, fecha: hoyReporte() }))}>
          Preparar WhatsApp
        </Button>
        {procesando && <span role="status" className="self-center text-sm">Generando archivo…</span>}
      </div>}>
      {error ? <div className="space-y-2"><p role="alert">{error}</p>
        <Button variant="outline" onClick={() => setReintento(reintento + 1)}>Reintentar</Button></div>
        : cargarAmbitos && fuentes === null || deshabilitado ? <p role="status">Cargando datos del reporte…</p>
        : !modelo || !ambito || !p ? <p role="status">No hay ámbitos disponibles para este reporte.</p>
        : mensaje !== null ? <div className="space-y-3">
          <Button size="sm" variant="outline" leftIcon={ArrowLeft} onClick={() => setMensaje(null)}>Volver al reporte</Button>
          <textarea aria-label="Mensaje para WhatsApp" rows={10} value={mensaje} onChange={(e) => setMensaje(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3" />
          <div className="flex flex-wrap gap-2">
            <Button variant="success" disabled={!mensaje.trim()}
              onClick={() => window.open('https://wa.me/?text=' + encodeURIComponent(mensaje.trim()), '_blank', 'noopener,noreferrer')}>Compartir por WhatsApp</Button>
            <Button variant="outline" leftIcon={Copy} onClick={() => navigator.clipboard.writeText(mensaje.trim())
              .then(() => toast.success('Mensaje copiado')).catch(() => toast.error('No se pudo copiar el mensaje'))}>Copiar</Button>
          </div>
        </div> : <div className="space-y-4">
          {extraSeccion}
          {ambito.aviso && <p role="status" className="text-sm">{ambito.aviso}</p>}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {lista.length > 1 && <Select label="Ámbito" value={ambito.id}
              options={lista.map(({ id, titulo }) => ({ value: id, label: titulo }))}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => { setAmbitoId(e.target.value); aplicar(VACIOS); }} />}
            <Select label="Agrupar por" value={p.grupo} options={opciones(gruposDe(ambito))}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => configurar({ grupo: e.target.value, columnas: [] })} />
            <Select label="Ordenar por" value={p.ordenar} options={opciones(ordenesDe(ambito, p.grupo))}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => configurar({ ordenar: e.target.value })} />
            <Select label="Dirección" value={p.direccion} options={[{value:'asc',label:'Ascendente'},{value:'desc',label:'Descendente'}]}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => configurar({ direccion: e.target.value as Preferencias['direccion'] })} />
            <Select label="Presentación" value={p.presentacion} options={[{value:'tabla',label:'Tabla'},{value:'fichas',label:'Fichas'}]}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => configurar({ presentacion: e.target.value as Preferencias['presentacion'] })} />
            <Select label="Orientación PDF" value={p.orientacion}
              options={[{value:'auto',label:'Automática'},{value:'portrait',label:'Vertical'},{value:'landscape',label:'Horizontal'}]}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => configurar({ orientacion: e.target.value as Preferencias['orientacion'] })} />
          </div>
          {ambito.fecha && <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Desde" type="date" value={filtros.desde} max={filtros.hasta || undefined}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => aplicar({ ...filtros, desde: e.target.value })} />
              <Input label="Hasta" type="date" value={filtros.hasta} min={filtros.desde || undefined}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => aplicar({ ...filtros, hasta: e.target.value })} />
            </div>
            <div className="flex flex-wrap gap-2">{atajosFecha().map(([texto, desde, hasta]) =>
              <Button key={texto} size="sm" variant="ghost" onClick={() => aplicar({ ...filtros, desde, hasta })}>{texto}</Button>)}</div>
          </>}
          <details className="space-y-2 rounded-xl border border-slate-700 p-3">
            <summary className="cursor-pointer font-semibold">Filtros {modelo.filtros.length > 0 ? `(${modelo.filtros.length})` : ''}</summary>
            <div className="grid gap-2 sm:grid-cols-2">
              {filtrosDisponibles.map(({ nombre, opciones }) => (
                <ValoresFiltro key={ambito.id + ':' + nombre} nombre={nombre} opciones={opciones}
                  seleccion={filtros.valores[nombre] ?? []}
                  onChange={(valores) => aplicar({ ...filtros, valores: { ...filtros.valores, [nombre]: valores } })} />
              ))}
            </div>
            <Button size="sm" variant="outline" onClick={() => aplicar(VACIOS)}>Limpiar filtros</Button>
          </details>
          {(Boolean(filtros.desde || filtros.hasta) || modelo.filtros.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/50 px-3 py-2 text-xs">
              <span className="font-semibold text-slate-300">Filtros activos:</span>
              {(filtros.desde || filtros.hasta) && (
                <span className="rounded-md bg-brand-500/15 px-2 py-0.5 text-brand-300">Período: {modelo.periodo}</span>
              )}
              {modelo.filtros.map((f) => (
                <span key={f} className="rounded-md bg-slate-800 px-2 py-0.5 text-slate-200">{f}</span>
              ))}
              <Button size="sm" variant="ghost" onClick={() => aplicar(VACIOS)}>Limpiar todo</Button>
            </div>
          )}
          <details className="space-y-2 rounded-xl border border-slate-700 p-3">
            <summary className="cursor-pointer font-semibold">Columnas ({p.columnas.length})</summary>
            <div className="flex flex-wrap gap-3">{columnasDe(ambito, p.grupo).map((valor) => (
              <label key={valor} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={p.columnas.includes(valor)}
                  disabled={p.columnas.length === 1 && p.columnas.includes(valor)}
                  onChange={() => configurar({ columnas: columnasDe(ambito, p.grupo).filter((columna) =>
                    columna === valor ? !p.columnas.includes(valor) : p.columnas.includes(columna)) })} />{valor}
              </label>
            ))}</div>
            <Button size="sm" variant="ghost" onClick={() => configurar({ columnas: [] })}>Restaurar columnas</Button>
          </details>
          {rangoInvalido ? <p role="alert">Hasta debe ser igual o posterior a Desde.</p> :
            <VistaPreviaReporte modelo={modelo} presentacion={p.presentacion} pagina={paginaActual} />}
          {!rangoInvalido && paginas > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm">Página {paginaActual} de {paginas} · {modelo.filas.length} filas en la exportación</span>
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

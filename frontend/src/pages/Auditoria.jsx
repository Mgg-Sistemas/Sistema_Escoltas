import { useOutletContext } from 'react-router-dom';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import ReporteModulo from "../components/ReporteModulo.jsx";
import BotonRestablecerModulo from "../components/BotonRestablecerModulo.jsx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  FileText,
  Filter,
  History,
  RefreshCw,
  Search,
} from 'lucide-react';
import { SelectorBuscable, Badge, Button, Card, Input, Modal, Pagination, useToast } from '../components/ui.jsx';
import { apiFetch } from '../lib/api.js';
import { formatearFecha } from '../lib/data.js';
import { fechaRotacion } from '../lib/rotacion.js';
import { definirAmbito } from '../reportes/catalogoReportes';
import { moldearReporte, preferenciasSeguras } from '../reportes/reporteModuloMoldeable';
import { exportarPDF } from '../reportes/exportarModulo';
import VistaPreviaPdf from '../components/VistaPreviaPdf.jsx';

const zona = 'America/Caracas';
const nombreActor = (fila) => fila.usuario_nombre || (fila.usuario_id ? 'Usuario sin perfil' : 'Sistema');
const fechaHora = (valor) => valor ? new Date(valor).toLocaleString('es-VE', {
  dateStyle: 'short', timeStyle: 'short', timeZone: zona,
}) : '—';
const claveDia = new Intl.DateTimeFormat('en-CA', { timeZone: zona, dateStyle: 'short' });
const horaEvento = new Intl.DateTimeFormat('es-VE', { timeZone: zona, timeStyle: 'short' });
const duracion = (segundos) => {
  const minutos = Math.floor(Number(segundos) / 60);
  return minutos >= 60 ? `${Math.floor(minutos / 60)} h ${minutos % 60} min` : `${minutos} min`;
};

function contarPor(filas, clave, etiqueta = clave) {
  const grupos = new Map();
  filas.forEach((fila) => {
    const id = clave(fila);
    const grupo = grupos.get(id) ?? { id, titulo: etiqueta(fila), total: 0 };
    grupo.total += 1;
    grupos.set(id, grupo);
  });
  return [...grupos.values()].sort((a, b) => b.total - a.total || a.titulo.localeCompare(b.titulo));
}

function accionesPorDia(filas) {
  const dias = new Map();
  for (const fila of filas) {
    const fecha = claveDia.format(new Date(fila.created_at));
    if (!dias.has(fecha)) dias.set(fecha, []);
    dias.get(fecha).push(fila);
  }
  return [...dias].sort(([a], [b]) => b.localeCompare(a));
}

function Indicadores({ datos }) {
  return <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    {datos.map(([etiqueta, valor, nota, destaque]) => <div key={etiqueta}
      className={`rounded-2xl border bg-[#23272e] px-4 py-4 sm:px-5 ${destaque ? 'border-emerald-500/50' : 'border-slate-700'}`}>
      <dt className="text-xs font-bold uppercase tracking-wide text-slate-400">{etiqueta}</dt>
      <dd className={`mt-2 font-mono text-2xl font-bold sm:text-3xl ${destaque ? 'text-emerald-300' : 'text-slate-100'}`}>{valor}</dd>
      {nota && <dd className="mt-2 text-xs text-slate-400">{nota}</dd>}
    </div>)}
  </dl>;
}

function ResumenBarras({ titulo, filas, formato = (n) => n, alSeleccionar, verde = false }) {
  const maximo = Math.max(1, ...filas.map((fila) => fila.total));
  return (
    <Card title={titulo}>
      {!filas.length && <p className="text-sm text-slate-400">Sin actividad en el período.</p>}
      <ul className="max-h-64 space-y-2 overflow-y-auto">
        {filas.map(({ id, titulo: nombre, total }) => {
          const contenido = <>
            <span className="truncate" title={nombre}>{nombre}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-slate-700" aria-hidden="true">
              <span className={`block h-full rounded-full ${verde ? 'bg-emerald-400' : 'bg-orange-400'}`} style={{ width: `${total / maximo * 100}%` }} />
            </span>
            <strong className="text-right font-mono">{formato(total)}</strong>
          </>;
          const clases = 'grid w-full grid-cols-[minmax(0,1.2fr)_minmax(1rem,2fr)_5rem] items-center gap-3 text-left text-xs sm:text-sm';
          return (
            <li key={id}>
              {alSeleccionar
                ? <button type="button" className={clases + ' hover:text-orange-300'} onClick={() => alSeleccionar(id)}>{contenido}</button>
                : <div className={clases}>{contenido}</div>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function CambiosAuditados({ descripcion }) {
  const { detalle = [], compara } = descripcion ?? {};
  if (!detalle.length) return <p className="rounded-xl border border-slate-700 p-4 text-sm text-slate-400">
    No se registraron cambios en campos operativos para esta acción.
  </p>;
  return (
    <dl className="divide-y divide-slate-700 overflow-hidden rounded-xl border border-slate-700">
      {detalle.map(({ campo, antes, despues }) => <div key={campo} className="grid gap-2 p-3 text-sm sm:grid-cols-[1fr_2fr]">
        <dt className="font-semibold">{campo}</dt>
        <dd className={compara ? 'grid min-w-0 grid-cols-2 gap-3' : 'min-w-0'}>
          {compara ? (
            <>
              <div className="break-words"><span className="block text-xs text-slate-400">Antes</span>{antes ?? '—'}</div>
              <div className="break-words"><span className="block text-xs text-slate-400">Después</span>{despues ?? '—'}</div>
            </>
          ) : <span className="break-words">{despues ?? antes ?? '—'}</span>}
        </dd>
      </div>)}
    </dl>
  );
}

const moduloDe = (reg) => reg.descripcion?.modulo || 'Otros';
const accionDe = (reg) => reg.descripcion?.titulo || 'Actividad registrada';

export default function Auditoria() {
  const lite = useOutletContext()?.modoInterfaz === 'lite';
  const toast = useToast();
  const [registros, setRegistros] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtroTabla, setFiltroTabla] = useState('todas');
  const [filtroOperacion, setFiltroOperacion] = useState('todas');
  const [pagina, setPagina] = useState(1);
  const [registroSeleccionado, setRegistroSeleccionado] = useState(null);
  const hoy = claveDia.format(new Date());
  const [desde, setDesde] = useState(() => fechaRotacion(hoy, -6));
  const [hasta, setHasta] = useState(hoy);
  const [atajo, setAtajo] = useState('semana');
  const [pdf, setPdf] = useState(null);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [presencia, setPresencia] = useState([]);
  const [cargandoPresencia, setCargandoPresencia] = useState(true);
  const [ahora, setAhora] = useState(Date.now);
  const [errorPresencia, setErrorPresencia] = useState('');
  const [refrescarPresencia, setRefrescarPresencia] = useState(0);
  const [filtroActor, setFiltroActor] = useState('todos');
  const [actividadDiaria, setActividadDiaria] = useState(null);
  const [filtroDia, setFiltroDia] = useState('');
  const consultaActual = useRef();
  const periodoValido = Boolean(desde && hasta && desde <= hasta);

  const cargar = useCallback(async () => {
    consultaActual.current?.abort();
    if (!periodoValido) {
      setRegistros([]);
      setCargando(false);
      return;
    }
    const consulta = new AbortController();
    consultaActual.current = consulta;
    setCargando(true);
    try {
      const params = new URLSearchParams({
        fecha_desde: `${desde}T00:00:00-04:00`,
        fecha_hasta: `${hasta}T23:59:59.999999-04:00`,
        limit: '500',
      });
      const filas = [];
      for (;;) {
        const data = await apiFetch(`/auditoria?${params}`, { senal: consulta.signal });
        filas.push(...data);
        if (data.length < 500) break;
        params.set('antes_id', data.at(-1).id);
      }
      if (!consulta.signal.aborted) setRegistros(filas);
    } catch (error) {
      if (!consulta.signal.aborted) {
        setRegistros([]);
        toast.error('No se pudo cargar la bitácora de auditoría', error.message);
      }
    } finally {
      if (!consulta.signal.aborted) setCargando(false);
    }
  }, [desde, hasta, periodoValido, toast]);

  useEffect(() => {
    cargar();
    return () => consultaActual.current?.abort();
  }, [cargar]);

  useRealtimeRecarga(cargar, { tablas: ['auditoria'] });

  useEffect(() => {
    const intervalo = window.setInterval(() => setAhora(Date.now()), 15_000);
    return () => window.clearInterval(intervalo);
  }, []);

  const desdePresencia = periodoValido ? desde : hoy;
  const hastaPresencia = periodoValido ? hasta : hoy;
  useEffect(() => {
    setCargandoPresencia(true);
    const consulta = new AbortController();
    async function cargarPresencia() {
      try {
        const filas = await apiFetch(`/auditoria/presencia?desde=${desdePresencia}&hasta=${hastaPresencia}`, { senal: consulta.signal });
        if (!consulta.signal.aborted) {
          setPresencia(filas);
          setAhora(Date.now());
          setErrorPresencia('');
        }
      } catch (error) {
        if (!consulta.signal.aborted) {
          setPresencia([]);
          setErrorPresencia(error.message);
        }
      } finally {
        if (!consulta.signal.aborted) setCargandoPresencia(false);
      }
    }
    void cargarPresencia();
    const intervalo = window.setInterval(cargarPresencia, 60_000);
    return () => { consulta.abort(); window.clearInterval(intervalo); };
  }, [desdePresencia, hastaPresencia, refrescarPresencia]);

  useEffect(() => {
    setActividadDiaria(null);
    if (!periodoValido || ['todos', 'sistema'].includes(filtroActor)) return;
    const consulta = new AbortController();
    const cargarActividad = async () => {
      try {
        const filas = await apiFetch(`/auditoria/presencia/${filtroActor}?desde=${desde}&hasta=${hasta}`, { senal: consulta.signal });
        if (!consulta.signal.aborted) setActividadDiaria({ filas });
      } catch (error) {
        if (!consulta.signal.aborted) setActividadDiaria({ error: error.message });
      }
    };
    void cargarActividad();
    const intervalo = window.setInterval(cargarActividad, 60_000);
    return () => { consulta.abort(); window.clearInterval(intervalo); };
  }, [filtroActor, desde, hasta, periodoValido, refrescarPresencia]);

  const actores = contarPor(registros, (r) => r.usuario_id ?? 'sistema', nombreActor);
  const conectados = presencia.filter((r) => r.conectado && ahora - Date.parse(r.ultimo_latido) <= 180_000)
    .sort((a, b) => Date.parse(a.inicio_conexion || a.ultimo_latido) - Date.parse(b.inicio_conexion || b.ultimo_latido));
  const tiempos = presencia.filter((r) => Number(r.segundos) > 0).map((r) => ({
    id: r.usuario_id, titulo: r.nombre || 'Usuario sin nombre', total: Number(r.segundos),
  })).sort((a, b) => b.total - a.total);
  const operaciones = [...new Set(registros.map(accionDe))].sort();
  const personas = new Map(actores.map((r) => [r.id, { id: r.id, nombre: r.titulo, acciones: r.total }]));
  for (const fila of presencia) {
    personas.set(fila.usuario_id, { ...fila, id: fila.usuario_id, nombre: fila.nombre || 'Usuario sin nombre',
      acciones: personas.get(fila.usuario_id)?.acciones ?? 0 });
  }
  const usuarios = [...personas.values()].filter(({ id }) => id !== 'sistema')
    .sort((a, b) => Number(b.segundos ?? 0) - Number(a.segundos ?? 0) || b.acciones - a.acciones);
  const usuarioDetalle = personas.get(filtroActor);
  const enDetalle = filtroActor !== 'todos';
  const vivoIds = new Set(conectados.map((r) => r.usuario_id));
  const diasActividad = actividadDiaria?.filas ?? [];

  function seleccionarActor(id) {
    setFiltroActor(id);
    setPagina(1);
  }

  function cambiarPeriodo(inicio, fin) {
    setDesde(inicio);
    setHasta(fin);
    setFiltroDia('');
    setFiltroTabla('todas');
    setFiltroOperacion('todas');
    setPagina(1);
  }

  // Tablas únicas presentes en auditoría
  const tablasDisponibles = useMemo(() => {
    const set = new Set(registros.map(moduloDe));
    return Array.from(set).sort();
  }, [registros]);

  // Filtrado
  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return registros.filter((reg) => {
      const coincideTabla = filtroTabla === 'todas' || moduloDe(reg) === filtroTabla;
      const coincideOperacion = filtroOperacion === 'todas' || accionDe(reg) === filtroOperacion;
      const coincideActor = filtroActor === 'todos' || (reg.usuario_id ?? 'sistema') === filtroActor;
      const coincideDia = !filtroDia || claveDia.format(new Date(reg.created_at)) === filtroDia;
      const coincideTexto =
        !texto ||
        [nombreActor(reg), moduloDe(reg), accionDe(reg), reg.descripcion?.referencia,
          ...(reg.descripcion?.detalle ?? []).flatMap(({ campo, antes, despues }) => [campo, antes, despues])].some((val) =>
          String(val || '').toLowerCase().includes(texto),
        );
      return coincideTabla && coincideOperacion && coincideActor && coincideDia && coincideTexto;
    });
  }, [registros, filtroTabla, filtroOperacion, filtroActor, filtroDia, busqueda]);

  const porPagina = 12;
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const paginaVisible = Math.min(pagina, totalPaginas);
  const timeline = accionesPorDia(filtrados.slice((paginaVisible - 1) * porPagina, paginaVisible * porPagina));
  const ambitos = [
    definirAmbito('eventos', 'Historial de auditoría', ['Fecha y hora', 'Usuario', 'Módulo', 'Acción', 'Referencia', 'Detalle'],
      filtrados.map((r) => [fechaHora(r.created_at), nombreActor(r), moduloDe(r), accionDe(r), r.descripcion?.referencia,
        r.descripcion?.detalle?.map(({ campo, antes, despues }) =>
          `${campo}: ${r.descripcion.compara ? `${antes ?? '—'} → ${despues ?? '—'}` : despues ?? antes}`).join('\n')])),
    definirAmbito('actividad', 'Tiempo activo estimado', ['Usuario', 'Tiempo activo', 'Última actividad'],
      presencia.filter((r) => filtroActor === 'todos' || r.usuario_id === filtroActor)
        .map((r) => [r.nombre, duracion(r.segundos), fechaHora(r.ultimo_latido)])),
  ];
  if (enDetalle && actividadDiaria?.filas) {
    ambitos.push(definirAmbito('actividad-diaria', 'Actividad por día · ' + (usuarioDetalle?.nombre || 'Usuario'),
      ['Fecha', 'Tiempo activo', 'Sesiones del día', 'Última actividad'],
      diasActividad.map((r) => [r.fecha, duracion(r.segundos), Number(r.sesiones), fechaHora(r.ultimo_latido)])));
  }

  async function previsualizarPdf() {
    const ambito = ambitos.find(({ filas }) => filas.length) ?? ambitos[0];
    const preferencias = preferenciasSeguras(ambito);
    const modelo = moldearReporte(ambito, { desde: '', hasta: '', valores: {} }, preferencias);
    const periodo = atajo === 'todo' ? 'Todo el historial' : `${formatearFecha(desde)} al ${formatearFecha(hasta)}`;
    setGenerandoPdf(true);
    try {
      const titulo = enDetalle ? `Auditoría · ${usuarioDetalle?.nombre || 'Usuario'}` : 'Auditoría de usuarios';
      setPdf({ pdf: await exportarPDF(titulo, { ...modelo, periodo }, preferencias), archivo: `auditoria-${hasta}.pdf` });
    } catch (error) {
      toast.error('No se pudo generar el PDF de auditoría', error.message);
    } finally {
      setGenerandoPdf(false);
    }
  }

  const toneOperacion = (op) => {
    switch (op.toUpperCase()) {
      case 'INSERT':
        return 'verde';
      case 'UPDATE':
        return 'azul';
      case 'DELETE':
        return 'rojo';
      default:
        return 'gris';
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div>
              {enDetalle && <Button size="sm" variant="ghost" leftIcon={ArrowLeft} onClick={() => seleccionarActor('todos')}>Volver a la auditoría</Button>}
              <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
                {enDetalle ? usuarioDetalle?.nombre || 'Actividad del usuario' : 'Auditoría de usuarios'}
              </h1>
              <p className="mt-1 max-w-lg text-sm text-slate-400">
                {enDetalle ? vivoIds.has(filtroActor) ? 'Conectado' : 'Actividad del usuario' : 'Consulta las conexiones y acciones. Selecciona un usuario para ver su historial.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!lite && <>
            <Button type="button" size="sm" variant="outline" leftIcon={FileText}
              loading={generandoPdf} disabled={cargando || !periodoValido || !ambitos.some(({ filas }) => filas.length)}
              onClick={previsualizarPdf}>Vista previa PDF</Button>
            <ReporteModulo archivo={`auditoria-${desde}-${hasta}`} ambitos={ambitos} deshabilitado={cargando || !periodoValido} />
            <BotonRestablecerModulo
              modulo="auditoria"
              size="md"
              label="Restablecer Bitácora"
              onRestablecido={cargar}
            />
          </>}
          <Button size="md" variant="outline" leftIcon={RefreshCw} onClick={() => {
            void cargar();
            setRefrescarPresencia((n) => n + 1);
          }} loading={cargando}>
            Actualizar Bitácora
          </Button>
        </div>
      </header>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span id="periodo-auditoria" className="text-xs font-bold uppercase tracking-wide text-slate-400">Período</span>
          <div role="group" aria-labelledby="periodo-auditoria" className="flex flex-wrap gap-1 rounded-xl border border-slate-700 p-1">
            {[
              ['hoy', 'Hoy', hoy],
              ['semana', 'Últimos 7 días', fechaRotacion(hoy, -6)],
              ['mes', 'Este mes', hoy.slice(0, 7) + '-01'],
              ['todo', 'Todo', '0001-01-01'],
              ['rango', 'Rango…', null],
            ].map(([id, etiqueta, inicio]) => (
              <button key={id} type="button" aria-pressed={atajo === id}
                className={`min-h-8 rounded-lg px-3 text-xs font-semibold ${atajo === id ? 'bg-orange-400 text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`}
                onClick={() => {
                  setAtajo(id);
                  if (inicio) cambiarPeriodo(inicio, hoy);
                  else if (atajo === 'todo') cambiarPeriodo(fechaRotacion(hoy, -6), hoy);
                }}>{etiqueta}</button>
            ))}
          </div>
        </div>
        {atajo === 'rango' && <div className="flex flex-wrap gap-3">
          <Input label="Desde" type="date" value={desde} max={hasta || undefined}
            onChange={(e) => cambiarPeriodo(e.target.value, hasta)} />
          <Input label="Hasta" type="date" value={hasta} min={desde || undefined}
            onChange={(e) => cambiarPeriodo(desde, e.target.value)} />
        </div>}
        {!periodoValido && <p role="alert" className="text-sm text-amber-300">Selecciona un período válido.</p>}
      </div>

      {periodoValido && <Indicadores datos={enDetalle ? [
        ['Tiempo activo', actividadDiaria?.filas ? duracion(diasActividad.reduce((total, r) => total + Number(r.segundos), 0)) : '—'],
        ['Acciones registradas', cargando ? '…' : usuarioDetalle?.acciones ?? 0],
        ['Días con actividad', new Set([
          ...diasActividad.map((r) => r.fecha),
          ...registros.filter((r) => (r.usuario_id ?? 'sistema') === filtroActor).map((r) => claveDia.format(new Date(r.created_at))),
        ]).size],
        ['Última actividad', fechaHora(diasActividad[0]?.ultimo_latido)],
      ] : [
        ['Conectados ahora', cargandoPresencia || errorPresencia ? '—' : conectados.length, 'Actividad en los últimos 3 min', true],
        ['Tiempo activo total', errorPresencia || cargandoPresencia ? '—' : duracion(tiempos.reduce((sum, r) => sum + r.total, 0)), 'Estimado en el período'],
        ['Usuarios activos', cargando || cargandoPresencia ? '…' : new Set([...actores.filter((r) => r.id !== 'sistema'), ...tiempos].map((r) => r.id)).size, 'Con conexiones o acciones'],
        ['Acciones registradas', cargando ? '…' : registros.length, 'En el período'],
      ]} />}

      {!enDetalle && <section className="rounded-2xl border border-emerald-500/40 bg-[#20282b] p-4" aria-labelledby="conectados-auditoria">
        <h2 id="conectados-auditoria" className="mb-3 text-sm font-bold uppercase tracking-wide text-emerald-200">
          Conectados ahora{!cargandoPresencia && !errorPresencia ? ` (${conectados.length})` : ''}
        </h2>
        {cargandoPresencia ? <p role="status">Consultando conexiones…</p>
          : errorPresencia ? <p role="status" className="text-sm text-amber-300">No se pudo consultar la presencia. {errorPresencia}</p>
            : !conectados.length ? <p className="text-sm text-slate-400">No hay usuarios conectados recientemente.</p>
              : <ul className="flex flex-wrap gap-2">
                {conectados.map((r) => {
                  const inicio = r.inicio_conexion || r.ultimo_latido;
                  const segundos = Math.max(0, (ahora - Date.parse(inicio)) / 1000);
                  return <li key={r.usuario_id}>
                    <button type="button" onClick={() => seleccionarActor(r.usuario_id)}
                      title={`Desde ${fechaHora(inicio)}`}
                      className="flex min-h-9 items-center gap-2 rounded-full border border-slate-700 bg-[#171c23] px-3 text-left text-sm hover:border-emerald-500/60">
                      <span className="size-2 shrink-0 rounded-full bg-emerald-400" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block break-words font-semibold">{r.nombre || 'Usuario sin nombre'}</span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-300">
                        {segundos < 60 ? 'Menos de 1 min' : duracion(segundos)}
                      </span>
                    </button>
                  </li>;
                })}
              </ul>}
      </section>}

      {!lite && periodoValido && enDetalle && filtroActor !== 'sistema' && (
        actividadDiaria?.error ? <p role="alert" className="text-sm text-amber-300">{actividadDiaria.error}</p>
          : !actividadDiaria ? <p role="status">Cargando actividad diaria…</p>
            : <ResumenBarras titulo="Tiempo activo por día" filas={diasActividad.map((r) => ({
              id: r.fecha, titulo: `${formatearFecha(r.fecha)} · ${r.sesiones} sesiones`, total: Number(r.segundos),
            }))} formato={duracion} />
      )}

      {!lite && periodoValido && !enDetalle && <div className="grid gap-4 lg:grid-cols-2">
        <ResumenBarras titulo="Tiempo activo por usuario" filas={tiempos} formato={duracion} alSeleccionar={seleccionarActor} verde />
        <ResumenBarras titulo="Acciones por usuario" filas={actores} alSeleccionar={seleccionarActor} />
        <ResumenBarras titulo="Acciones por módulo" filas={contarPor(registros, moduloDe)}
          alSeleccionar={(id) => { setFiltroTabla(id); setPagina(1); }} />
        <ResumenBarras titulo="Actividad diaria" filas={contarPor(registros,
          (r) => claveDia.format(new Date(r.created_at)), (r) => formatearFecha(claveDia.format(new Date(r.created_at))))
          .sort((a, b) => b.id.localeCompare(a.id))}
          alSeleccionar={(id) => { setFiltroDia(id); setPagina(1); }} />
      </div>}

      <Card
        title={enDetalle ? 'Detalle de acciones' : 'Lo que pasó'}
        subtitle={`${filtrados.length} eventos registrados`}
        actions={filtroDia && <Button size="sm" variant="outline" onClick={() => { setFiltroDia(''); setPagina(1); }}>
          {formatearFecha(filtroDia)} · Quitar filtro
        </Button>}
      >
        {/* Filtros */}
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value.toLocaleUpperCase("es"));
                setPagina(1);
              }}
              aria-label="Buscar eventos de auditoría"
              placeholder="Buscar usuario, módulo o registro…"
              className="block min-h-11 w-full rounded-xl border border-slate-700 bg-slate-900/80 pl-10 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#ff8a00] focus:outline-none focus:ring-2 focus:ring-[#ff8a00]/20"
            />
          </div>

          <div className="relative">
            <SelectorBuscable nombre="módulo de auditoría"
              value={filtroTabla}
              onChange={(e) => {
                setFiltroTabla(e.target.value);
                setPagina(1);
              }}
              className="block min-h-11 w-full appearance-none rounded-xl border border-slate-700 bg-slate-900/80 pl-10 pr-3 text-sm text-slate-100 focus:border-[#ff8a00] focus:outline-none focus:ring-2 focus:ring-[#ff8a00]/20"
            >
              <option value="todas">Todos los módulos</option>
              {tablasDisponibles.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </SelectorBuscable>
          </div>

          <div className="relative">
            <Filter className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-slate-400" aria-hidden="true" />
            <SelectorBuscable nombre="acción de auditoría"
              value={filtroOperacion}
              onChange={(e) => {
                setFiltroOperacion(e.target.value);
                setPagina(1);
              }}
              className="block min-h-11 w-full appearance-none rounded-xl border border-slate-700 bg-slate-900/80 pl-10 pr-3 text-sm text-slate-100 focus:border-[#ff8a00] focus:outline-none focus:ring-2 focus:ring-[#ff8a00]/20"
            >
              <option value="todas">Todas las acciones</option>
              {operaciones.map((op) => <option key={op} value={op}>{op}</option>)}
            </SelectorBuscable>
          </div>
          <SelectorBuscable nombre="usuario de auditoría" value={filtroActor}
            onChange={(e) => seleccionarActor(e.target.value)}>
            <option value="todos">Todos los usuarios</option>
            {[...new Map([...actores, ...presencia.map((r) => ({
              id: r.usuario_id, titulo: r.nombre || 'Usuario sin nombre',
            }))].map((r) => [r.id, r.titulo]))].map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
          </SelectorBuscable>
        </div>

        {/* Tabla de Registros */}
        {cargando ? (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400">
            <RefreshCw className="h-8 w-8 animate-spin text-[#ff8a00] mb-2" />
            <p className="text-sm">Consultando bitácora de auditoría…</p>
          </div>
        ) : filtrados.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center rounded-2xl border border-dashed border-slate-700 bg-slate-900/30 p-6">
            <History className="h-8 w-8 text-slate-500 mb-2" />
            <p className="text-sm font-bold text-slate-300">No se encontraron eventos</p>
            <p className="text-xs text-slate-500 mt-1">Prueba con otros términos de búsqueda.</p>
          </div>
        ) : (
          <div className="space-y-5">
            {timeline.map(([dia, eventos]) => (
              <section key={dia}>
                <h3 className="mb-2 text-sm font-semibold text-orange-200">{formatearFecha(dia)}</h3>
                <ol className="ml-2 space-y-2 border-l border-slate-700 pl-4">
                  {eventos.map((reg) => (
                    <li key={reg.id} className="relative rounded-xl border border-slate-700 bg-[#171c23] p-3">
                      <span aria-hidden="true" className="absolute -left-[21px] top-4 size-2 rounded-full bg-orange-400" />
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words font-semibold">{accionDe(reg)}{reg.descripcion?.referencia ? ' · ' + reg.descripcion.referencia : ''}</p>
                          <p className="mt-1 text-xs text-slate-400">{moduloDe(reg)}{!enDetalle ? ' · ' + nombreActor(reg) : ''}</p>
                        </div>
                        <time dateTime={reg.created_at} className="text-xs text-slate-400">{horaEvento.format(new Date(reg.created_at))}</time>
                      </div>
                      {!!reg.descripcion?.detalle?.length && <ul className="mt-2 space-y-0.5 break-words text-xs text-slate-300">
                        {reg.descripcion.detalle.slice(0, 3).map(({ campo, antes, despues }) => <li key={campo}>
                          <strong>{campo}</strong>{' · '}{reg.descripcion.compara ? `${antes ?? '—'} → ${despues ?? '—'}` : despues ?? antes}
                        </li>)}
                      </ul>}
                      <Button size="sm" variant="ghost" onClick={() => setRegistroSeleccionado(reg)}>Ver detalle</Button>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}

        <div className="mt-4">
          <Pagination page={paginaVisible} totalPages={totalPaginas} totalItems={filtrados.length} onChange={setPagina} />
        </div>
      </Card>

      {!enDetalle && <Card title="Usuarios en el período">
        {!usuarios.length ? <p className="text-sm text-slate-400">Sin actividad de usuarios en el período.</p> :
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {usuarios.map((usuario) => (
              <li key={usuario.id}>
                <button type="button" className="w-full rounded-xl border border-slate-700 p-3 text-left hover:border-orange-400"
                  onClick={() => seleccionarActor(usuario.id)}>
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="break-words">{usuario.nombre}</strong>
                    {vivoIds.has(usuario.id) && <Badge tone="verde">Conectado</Badge>}
                  </span>
                  <span className="mt-2 flex flex-wrap gap-4 text-sm text-slate-400">
                    <span>{usuario.acciones} acciones</span>
                    <span>{duracion(usuario.segundos ?? 0)} de actividad</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>}
      </Card>}

      {pdf && <VistaPreviaPdf documento={pdf} onClose={() => setPdf(null)} />}

      {registroSeleccionado && (
        <Modal open size="lg" onClose={() => setRegistroSeleccionado(null)}
          title={accionDe(registroSeleccionado)}>
          <div className="space-y-4">
            <Badge tone={toneOperacion(registroSeleccionado.operacion)}>{moduloDe(registroSeleccionado)}</Badge>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {[
                ['Usuario', nombreActor(registroSeleccionado)],
                ['Fecha y hora', fechaHora(registroSeleccionado.created_at)],
                ['Evento', `#${registroSeleccionado.id}`],
                ...(registroSeleccionado.descripcion?.referencia ? [['Referencia', registroSeleccionado.descripcion.referencia]] : []),
              ].map(([etiqueta, valor]) => <div key={etiqueta} className="rounded-xl border border-slate-700 p-3">
                <dt className="text-slate-400">{etiqueta}</dt><dd className="break-all font-medium">{valor}</dd>
              </div>)}
            </dl>
            <CambiosAuditados descripcion={registroSeleccionado.descripcion} />
          </div>
        </Modal>
      )}
    </div>
  );
}

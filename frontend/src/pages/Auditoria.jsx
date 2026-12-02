import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import ReporteModulo from "../components/ReporteModulo.jsx";
import BotonRestablecerModulo from "../components/BotonRestablecerModulo.jsx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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

const zona = 'America/Caracas';
const nombreActor = (fila) => fila.usuario_nombre || (fila.usuario_id ? 'Usuario sin perfil' : 'Sistema');
const fechaHora = (valor) => valor ? new Date(valor).toLocaleString('es-VE', {
  dateStyle: 'short', timeStyle: 'short', timeZone: zona,
}) : '—';
const claveDia = new Intl.DateTimeFormat('en-CA', { timeZone: zona, dateStyle: 'short' });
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

function ResumenBarras({ titulo, filas, formato = (n) => n, alSeleccionar }) {
  const maximo = Math.max(1, ...filas.map((fila) => fila.total));
  return (
    <Card title={titulo}>
      {!filas.length && <p className="text-sm text-slate-400">Sin actividad en el período.</p>}
      <ul className="max-h-56 space-y-2 overflow-y-auto">
        {filas.map(({ id, titulo: nombre, total }) => (
          <li key={id}>
            {alSeleccionar ? (
              <button type="button" className="flex w-full justify-between gap-3 text-left text-sm hover:text-orange-400"
                onClick={() => alSeleccionar(id)}><span>{nombre}</span><strong>{formato(total)}</strong></button>
            ) : <div className="flex justify-between gap-3 text-sm"><span>{nombre}</span><strong>{formato(total)}</strong></div>}
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-700" aria-hidden="true">
              <div className="h-full bg-[#ff8a00]" style={{ width: `${total / maximo * 100}%` }} />
            </div>
          </li>
        ))}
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
  const [presencia, setPresencia] = useState([]);
  const [cargandoPresencia, setCargandoPresencia] = useState(true);
  const [ahora, setAhora] = useState(Date.now);
  const [errorPresencia, setErrorPresencia] = useState('');
  const [refrescarPresencia, setRefrescarPresencia] = useState(0);
  const [filtroActor, setFiltroActor] = useState('todos');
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

  const actores = contarPor(registros, (r) => r.usuario_id ?? 'sistema', nombreActor);
  const conectados = presencia.filter((r) => r.conectado && ahora - Date.parse(r.ultimo_latido) <= 180_000)
    .sort((a, b) => Date.parse(a.inicio_conexion || a.ultimo_latido) - Date.parse(b.inicio_conexion || b.ultimo_latido));
  const tiempos = presencia.filter((r) => Number(r.segundos) > 0).map((r) => ({
    id: r.usuario_id, titulo: r.nombre || 'Usuario sin nombre', total: Number(r.segundos),
  })).sort((a, b) => b.total - a.total);
  const operaciones = [...new Set(registros.map(accionDe))].sort();

  function seleccionarActor(id) {
    setFiltroActor(id);
    setPagina(1);
  }

  function cambiarPeriodo(inicio, fin) {
    setDesde(inicio);
    setHasta(fin);
    setFiltroDia('');
    setFiltroActor('todos');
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
  const visibles = filtrados.slice((paginaVisible - 1) * porPagina, paginaVisible * porPagina);
  const ambitos = [
    definirAmbito('eventos', 'Historial de auditoría', ['Fecha y hora', 'Usuario', 'Módulo', 'Acción', 'Referencia', 'Detalle'],
      filtrados.map((r) => [fechaHora(r.created_at), nombreActor(r), moduloDe(r), accionDe(r), r.descripcion?.referencia,
        r.descripcion?.detalle?.map(({ campo, antes, despues }) =>
          `${campo}: ${r.descripcion.compara ? `${antes ?? '—'} → ${despues ?? '—'}` : despues ?? antes}`).join('\n')])),
    definirAmbito('actividad', 'Tiempo activo estimado', ['Usuario', 'Tiempo activo', 'Última actividad'],
      presencia.filter((r) => filtroActor === 'todos' || r.usuario_id === filtroActor)
        .map((r) => [r.nombre, duracion(r.segundos), fechaHora(r.ultimo_latido)])),
  ];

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
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff8a00] to-[#ffd54a] p-0.5 shadow-md">
              <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-[#14171c]">
                <History className="h-5 w-5 text-[#ff8a00]" />
              </div>
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
                Bitácora de Auditoría
              </h1>
              <p className="text-xs font-bold text-[#ff8a00] uppercase tracking-wider">
                Control y Trazabilidad Operativa
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ReporteModulo archivo={`auditoria-${desde}-${hasta}`} ambitos={ambitos} deshabilitado={cargando || !periodoValido} />
          <BotonRestablecerModulo
            modulo="auditoria"
            size="md"
            label="Restablecer Bitácora"
            onRestablecido={cargar}
          />
          <Button size="md" variant="outline" leftIcon={RefreshCw} onClick={() => {
            void cargar();
            setRefrescarPresencia((n) => n + 1);
          }} loading={cargando}>
            Actualizar Bitácora
          </Button>
        </div>
      </header>

      <Card title="Usuarios conectados" subtitle={cargandoPresencia || errorPresencia
        ? undefined : `${conectados.length} en línea`}>
        {cargandoPresencia ? <p role="status">Consultando conexiones…</p>
          : errorPresencia ? <p role="status" className="text-sm text-amber-300">No se pudo consultar la presencia. {errorPresencia}</p>
            : !conectados.length ? <p className="text-sm text-slate-400">No hay usuarios conectados recientemente.</p>
              : <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {conectados.map((r) => {
                  const inicio = r.inicio_conexion || r.ultimo_latido;
                  const segundos = Math.max(0, (ahora - Date.parse(inicio)) / 1000);
                  return <li key={r.usuario_id}>
                    <button type="button" onClick={() => seleccionarActor(r.usuario_id)}
                      className="flex w-full items-start justify-between gap-3 rounded-xl border border-slate-700 p-3 text-left hover:border-emerald-500/60">
                      <span className="min-w-0">
                        <span className="block break-words font-semibold">{r.nombre || 'Usuario sin nombre'}</span>
                        <span className="block text-xs text-slate-400">Desde {fechaHora(inicio)}</span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap font-semibold text-emerald-300">
                        {segundos < 60 ? 'Menos de 1 min' : duracion(segundos)}
                      </span>
                    </button>
                  </li>;
                })}
              </ul>}
        <p className="mt-3 text-xs text-slate-400">Se considera en línea a quien registró actividad en los últimos 3 minutos.</p>
      </Card>

      <Card title="Actividad del sistema">
        <div className="flex flex-wrap items-end gap-3">
          <Input label="Desde" type="date" value={desde} max={hasta || undefined}
            onChange={(e) => cambiarPeriodo(e.target.value, hasta)} />
          <Input label="Hasta" type="date" value={hasta} min={desde || undefined}
            onChange={(e) => cambiarPeriodo(desde, e.target.value)} />
          <Button size="sm" variant="outline" onClick={() => cambiarPeriodo(fechaRotacion(hoy, -6), hoy)}>Últimos 7 días</Button>
          <Button size="sm" variant="outline" onClick={() => cambiarPeriodo(fechaRotacion(hoy, -29), hoy)}>Últimos 30 días</Button>
        </div>
        {!periodoValido && <p role="alert" className="mt-3 text-sm text-amber-300">Selecciona un período válido.</p>}
        <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
          {[
            ['Acciones registradas', cargando ? '…' : registros.length],
            ['Usuarios con acciones', cargando ? '…' : actores.filter((r) => r.id !== 'sistema').length],
            ['Tiempo activo estimado', errorPresencia || !periodoValido || cargandoPresencia ? '—' : duracion(tiempos.reduce((sum, r) => sum + r.total, 0))],
          ].map(([etiqueta, valor]) => (
            <div key={etiqueta} className="rounded-xl border border-slate-700 p-3">
              <dt className="text-sm text-slate-400">{etiqueta}</dt><dd className="mt-1 text-2xl font-bold">{valor}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-slate-400">El tiempo activo del período se estima mientras la aplicación está visible.</p>
      </Card>

      {periodoValido && <div className="grid gap-4 lg:grid-cols-2">
        <ResumenBarras titulo="Acciones por usuario" filas={actores} alSeleccionar={seleccionarActor} />
        <ResumenBarras titulo="Tiempo activo por usuario" filas={tiempos} formato={duracion} alSeleccionar={seleccionarActor} />
        <ResumenBarras titulo="Acciones por módulo" filas={contarPor(registros, moduloDe)}
          alSeleccionar={(id) => { setFiltroTabla(id); setPagina(1); }} />
        <ResumenBarras titulo="Actividad diaria" filas={contarPor(registros,
          (r) => claveDia.format(new Date(r.created_at)), (r) => formatearFecha(claveDia.format(new Date(r.created_at))))
          .sort((a, b) => b.id.localeCompare(a.id))}
          alSeleccionar={(id) => { setFiltroDia(id); setPagina(1); }} />
      </div>}

      <Card
        title="Historial de auditoría"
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
          <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#111418]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/60 text-slate-400 font-bold uppercase tracking-wider">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Acción</th>
                  <th className="py-3 px-4">Módulo</th>
                  <th className="py-3 px-4">Usuario</th>
                  <th className="py-3 px-4">Referencia</th>
                  <th className="py-3 px-4">Fecha y Hora</th>
                  <th className="py-3 px-4 text-right">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-200">
                {visibles.map((reg) => (
                  <tr key={reg.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4 font-mono text-slate-400">#{reg.id}</td>
                    <td className="py-3 px-4">
                      <Badge tone={toneOperacion(reg.operacion)}>
                        {accionDe(reg)}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-100">
                      {moduloDe(reg)}
                    </td>
                    <td className="py-3 px-4">{nombreActor(reg)}</td>
                    <td className="py-3 px-4 font-mono text-slate-400 text-[11px]">
                      {reg.descripcion?.referencia || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-300">
                      {fechaHora(reg.created_at)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setRegistroSeleccionado(reg)}
                      >
                        Ver Cambios
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4">
          <Pagination page={paginaVisible} totalPages={totalPaginas} totalItems={filtrados.length} onChange={setPagina} />
        </div>
      </Card>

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

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Button, Card, Field, Input } from './ui.jsx';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import { nombreCompleto, TABLAS } from '../lib/data.js';
import { descansoProgramado, tramosCalendario } from '../lib/rotacion.js';
import { supabase } from '../lib/supabase.js';

const MESES = new Intl.DateTimeFormat('es-VE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const HOY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' });
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const TIPO_ARRASTRE = 'application/x-escoltas-permiso';
const COLORES = ['#ff8c00', '#ffd700', '#c0c0c0', '#ffeb80', '#ffb800', '#ff6600', '#f2f2f2', '#a6a6a6'];
const ESTADOS = { libre: 'Libre', activo: 'Activo', pendiente: 'Sin programación', desconocido: 'Sin confirmar' };

function cubre(registro, fecha, indefinido = false) {
  return registro.fecha_inicio && registro.fecha_inicio <= fecha
    && (registro.fecha_fin || (indefinido ? '9999-12-31' : registro.fecha_inicio)) >= fecha;
}

export default function CalendarioDescansos({ escoltas, permisos, rotacion, alElegir, alMover, soloConsultar = false }) {
  const idBusqueda = React.useId();
  const hoy = HOY.format(new Date());
  const [mes, setMes] = useState(() => new Date(hoy.slice(0, 7) + '-01T00:00:00Z'));
  const [busqueda, setBusqueda] = useState('');
  const [consulta, setConsulta] = useState(null);
  const ultimaConsulta = useRef(0);
  const anio = mes.getUTCFullYear();
  const mesIndice = mes.getUTCMonth();
  const ultimoDia = new Date(Date.UTC(anio, mesIndice + 1, 0)).getUTCDate();
  const prefijo = mes.toISOString().slice(0, 7);
  const fechas = Array.from({ length: ultimoDia }, (_, i) => prefijo + '-' + String(i + 1).padStart(2, '0'));
  const cargarTurnos = useCallback(async () => {
    const solicitud = ++ultimaConsulta.current;
    try {
      const filas = [];
      const tamano = 500;
      for (let inicio = 0; ; inicio += tamano) {
        const { data, error } = await supabase.from(TABLAS.asignaciones)
          .select('escolta_id,fecha_inicio,fecha_fin,estado')
          .in('estado', ['activa', 'activo', 'planificada', 'finalizada'])
          .lte('fecha_inicio', prefijo + '-' + ultimoDia)
          .or(`fecha_fin.is.null,fecha_fin.gte.${prefijo}-01`)
          .order('id')
          .range(inicio, inicio + tamano - 1);
        if (solicitud !== ultimaConsulta.current) return;
        if (error) throw error;
        filas.push(...data);
        if (data.length < tamano) break;
      }
      setConsulta({ prefijo, filas });
    } catch {
      if (solicitud === ultimaConsulta.current) setConsulta({ prefijo, error: true });
    }
  }, [prefijo, ultimoDia]);

  useEffect(() => { cargarTurnos(); }, [cargarTurnos]);
  useRealtimeRecarga(cargarTurnos, { tablas: ['asignaciones'] });

  const listado = consulta?.prefijo === prefijo ? consulta : null;
  const permisosPorEscolta = new Map();
  for (const permiso of permisos) {
    if (!['pendiente', 'aprobado'].includes(permiso.estado)) continue;
    const anteriores = permisosPorEscolta.get(permiso.escolta_id) || [];
    anteriores.push(permiso);
    permisosPorEscolta.set(permiso.escolta_id, anteriores);
  }
  const asignacionesPorEscolta = new Map();
  for (const asignacion of listado?.filas || []) {
    const anteriores = asignacionesPorEscolta.get(asignacion.escolta_id) || [];
    anteriores.push(asignacion);
    asignacionesPorEscolta.set(asignacion.escolta_id, anteriores);
  }
  const filas = escoltas.map((escolta) => {
    const descansos = (permisosPorEscolta.get(escolta.id) || []).filter((p) => p.estado === 'aprobado');
    const asignaciones = asignacionesPorEscolta.get(escolta.id) || [];
    const estados = fechas.map((fecha) => {
      const libre = descansoProgramado(escolta.estado === 'activo' ? rotacion : null, escolta.id, fecha);
      if (libre === true || descansos.some((p) => cubre(p, fecha))) return 'libre';
      if (libre === false || asignaciones.some((a) => cubre(a, fecha, a.estado !== 'finalizada'))) return 'activo';
      return listado?.filas ? 'pendiente' : 'desconocido';
    });
    return { id: escolta.id, nombre: nombreCompleto(escolta), estados, activo: escolta.estado === 'activo' };
  });
  const filasVisibles = tramosCalendario(filas).filter(({ nombre }) =>
    nombre.toLocaleUpperCase('es').includes(busqueda.trim().toLocaleUpperCase('es')));
  const cambiarMes = (paso) => setMes(new Date(Date.UTC(anio, mesIndice + paso, 1)));

  return (
    <Card title="Calendario de descansos y trabajo">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Field label="Buscar escolta" htmlFor={idBusqueda}>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input id={idBusqueda} type="search" className="pl-10" placeholder="Nombre o apellido"
                value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
            </div>
          </Field>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" aria-label="Mes anterior" onClick={() => cambiarMes(-1)}><ChevronLeft size={16} /></Button>
            <span className="min-w-32 text-center text-sm font-semibold capitalize" aria-live="polite">{MESES.format(mes)}</span>
            <Button size="sm" variant="outline" aria-label="Mes siguiente" onClick={() => cambiarMes(1)}><ChevronRight size={16} /></Button>
          </div>
        </div>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <span className="font-semibold text-brand-300">L o barra de color · Libre</span>
          <span className="text-emerald-300">A · Activo</span>
          <span className="text-slate-400">— · Sin programación</span>
        </p>
        {alElegir && <p className="text-xs text-slate-400">{soloConsultar ? 'Selecciona un día con permiso para ver sus detalles.' : 'Selecciona un día para abrir un permiso. P indica un permiso pendiente.'}</p>}
        {!listado && escoltas.length > 0 && <p role="status">Cargando asignaciones…</p>}
        {listado?.error && <p role="status">No se pudieron cargar las asignaciones.</p>}
        {filasVisibles.length ? (
          <div tabIndex={0} role="region" aria-label="Calendario mensual por escolta"
            className="scrollbar-thin max-h-[65vh] overflow-auto rounded-xl border border-[#333944]">
            <table className="w-full table-fixed border-separate border-spacing-0 text-xs">
              <colgroup><col className="w-36 sm:w-56" />{fechas.map((f) => <col key={f} className="w-9 sm:w-10" />)}</colgroup>
              <thead>
                <tr>
                  <th scope="col" className="sticky left-0 top-0 z-[3] border-b border-r border-[#333944] bg-[#2b3038] px-3 py-2 text-left">Escolta</th>
                  {fechas.map((fecha, i) => (
                    <th key={fecha} scope="col" className={`sticky top-0 z-[2] border-b border-r border-[#333944] py-2 text-center ${fecha === hoy ? 'bg-[#543018] text-[#ffd700]' : 'bg-[#2b3038]'}`}>
                      <time dateTime={fecha} aria-current={fecha === hoy ? 'date' : undefined} className="block">
                        <span className="block text-[10px] opacity-70">{DIAS[new Date(Date.UTC(anio, mesIndice, i + 1)).getUTCDay()]}</span>
                        {i + 1}
                      </time>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filasVisibles.map(({ id, nombre, activo, tramos }) => (
                  <tr key={id} className="h-11">
                    <th scope="row" title={nombre} className="sticky left-0 z-[1] truncate border-b border-r border-[#333944] bg-[#23272e] px-3 text-left text-[#e7ecf3]">
                      <span aria-hidden="true" className={`mr-2 inline-block h-2 w-2 rounded-full ${activo ? 'bg-emerald-400' : 'bg-slate-500'}`} />{nombre}
                    </th>
                    {(alElegir
                      ? tramos.flatMap((tramo) => Array.from({ length: tramo.dias }, (_, offset) => ({
                        ...tramo, inicio: tramo.inicio + offset, dias: 1,
                        uneAnterior: offset > 0,
                        uneSiguiente: offset < tramo.dias - 1,
                      })))
                      : tramos).map(({ estado, inicio, dias, color, uneAnterior, uneSiguiente }) => {
                      const detalle = `${nombre} · ${ESTADOS[estado]} · ${fechas[inicio]}${dias > 1 ? ' a ' + fechas[inicio + dias - 1] : ''}`;
                      const fecha = fechas[inicio];
                      const permisoDelDia = permisosPorEscolta.get(id)?.find((permiso) =>
                        permiso.fecha_inicio <= fecha && (permiso.fecha_fin || permiso.fecha_inicio) >= fecha);
                      const pendiente = alElegir && permisoDelDia?.estado === 'pendiente';
                      const movible = alMover && permisoDelDia?.fecha_inicio === fecha;
                      const etiqueta = permisoDelDia
                        ? detalle + (permisoDelDia.estado === 'pendiente' ? ' · Permiso pendiente' : ' · Permiso aprobado')
                        : detalle;
                      const contenido = (
                        <>
                          {estado === 'libre' ? <span className={`block min-h-8 truncate px-1 py-2 font-bold text-[#141414] ${uneAnterior ? '' : 'rounded-l-md'} ${uneSiguiente ? '' : 'rounded-r-md'}`}
                            style={{ backgroundColor: COLORES[color % COLORES.length] }}
                            aria-label={detalle}>{pendiente ? 'P' : dias === 1 && !uneAnterior && !uneSiguiente ? 'L' : null}</span>
                            : pendiente ? <span className="font-semibold text-amber-300">P</span>
                              : <span aria-label={detalle} className={estado === 'activo' ? 'font-semibold text-emerald-300' : 'text-slate-500'}>{estado === 'activo' ? 'A' : estado === 'desconocido' ? '…' : '—'}</span>}
                        </>
                      );
                      return (
                        <td key={inicio} colSpan={dias} title={movible ? etiqueta + ' · Arrastra para mover' : etiqueta}
                          onDragOver={alMover ? (evento) => {
                            if (evento.dataTransfer.types.includes(TIPO_ARRASTRE)) evento.preventDefault();
                          } : undefined}
                          onDrop={alMover ? (evento) => {
                            const permisoId = evento.dataTransfer.getData(TIPO_ARRASTRE);
                            if (!permisoId) return;
                            evento.preventDefault();
                            alMover(permisoId, id, fecha);
                          } : undefined}
                          className={`border-b border-[#333944] py-1 text-center ${uneAnterior ? '' : 'pl-0.5'} ${uneSiguiente ? '' : 'border-r pr-0.5'} ${fecha === hoy ? 'bg-[#30281f]' : 'bg-[#272c34]'}`}>
                          {alElegir && (!soloConsultar || permisoDelDia) ? (
                            <button type="button" aria-label={etiqueta} draggable={Boolean(movible)}
                              onDragStart={movible ? (evento) => evento.dataTransfer.setData(TIPO_ARRASTRE, permisoDelDia.id) : undefined}
                              onClick={() => alElegir(id, fecha)}
                              className={`relative block min-h-8 w-full rounded-md hover:bg-slate-700 focus-visible:z-[1] ${movible ? 'cursor-grab ring-1 ring-inset ring-amber-400/50' : ''}`}>
                              {contenido}
                            </button>
                          ) : contenido}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm text-slate-400">{escoltas.length ? 'No hay escoltas que coincidan con la búsqueda.' : 'No hay escoltas disponibles para el calendario.'}</p>}
      </div>
    </Card>
  );
}

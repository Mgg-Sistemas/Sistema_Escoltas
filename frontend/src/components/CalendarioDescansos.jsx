import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Button, Card, Field, Input, Select } from './ui.jsx';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import { TABLAS } from '../lib/data.js';
import { construirMatrizCalendario, COLORES_LIBRE, ESTADOS_CALENDARIO as ESTADOS, nombreTipoPermiso } from '../lib/calendarioImagen.js';
import { supabase } from '../lib/supabase.js';

const MESES = new Intl.DateTimeFormat('es-VE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const HOY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' });
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const TIPO_ARRASTRE = 'application/x-escoltas-permiso';
export default function CalendarioDescansos({ escoltas, permisos, tiposPermiso, grupoId, grupos, onGrupo, rotacion, alElegir, alMover, soloConsultar = false, filtrosCalendario, onFiltrosCalendario }) {
  const idBusqueda = React.useId();
  const hoy = HOY.format(new Date());
  const { mes: prefijo, busqueda, filtroEstado } = filtrosCalendario;
  const mes = new Date(prefijo + '-01T00:00:00Z');
  const cambiarFiltro = (campo, valor) => onFiltrosCalendario((actual) => ({ ...actual, [campo]: valor }));
  const [consulta, setConsulta] = useState(null);
  const ultimaConsulta = useRef(0);
  const anio = mes.getUTCFullYear();
  const mesIndice = mes.getUTCMonth();
  const ultimoDia = new Date(Date.UTC(anio, mesIndice + 1, 0)).getUTCDate();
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
  const { fechas, grupos: equiposVisibles, totalPersonal } = construirMatrizCalendario({
    escoltas, permisos, asignaciones: listado?.filas || [], asignacionesConfirmadas: Boolean(listado?.filas),
    rotacion, categorias: grupos, grupoId, mes: prefijo, busqueda, filtroEstado,
  });
  const cambiarMes = (paso) => cambiarFiltro('mes', new Date(Date.UTC(anio, mesIndice + paso, 1)).toISOString().slice(0, 7));

  return (
    <Card title="Calendario de descansos y trabajo">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid w-full gap-3 sm:w-auto sm:grid-cols-2">
            <Field label="Buscar escolta" htmlFor={idBusqueda}>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <Input id={idBusqueda} type="search" className="pl-10" placeholder="Nombre o apellido"
                  value={busqueda} onChange={(e) => cambiarFiltro('busqueda', e.target.value)} />
              </div>
            </Field>
            <Select label="Grupo de personal" value={grupoId} onChange={(evento) => onGrupo(evento.target.value)}
              options={grupos.map(({ id, label }) => ({ value: id, label }))} />
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" aria-label="Mes anterior" onClick={() => cambiarMes(-1)}><ChevronLeft size={16} /></Button>
            <span className="min-w-32 text-center text-sm font-semibold capitalize" aria-live="polite">{MESES.format(mes)}</span>
            <Button size="sm" variant="outline" aria-label="Mes siguiente" onClick={() => cambiarMes(1)}><ChevronRight size={16} /></Button>
          </div>
        </div>
        <div role="group" aria-label="Filtrar calendario por estado" className="flex flex-wrap gap-2 text-xs">
          {[['', { texto: 'Todos', estilo: 'border-slate-600 text-slate-200' }], ...Object.entries(ESTADOS)].map(([estado, { texto, marca, estilo }]) => (
            <button key={estado} type="button" aria-pressed={filtroEstado === estado}
              onClick={() => cambiarFiltro('filtroEstado', filtroEstado === estado ? '' : estado)}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 font-semibold transition-colors ${estilo} ${filtroEstado === estado ? 'bg-slate-700 ring-1 ring-current' : 'bg-slate-900/30 hover:bg-slate-800'}`}>
              {marca && <span aria-hidden="true" className="font-mono">{marca}</span>}{texto}
            </button>
          ))}
        </div>
        {alElegir && <p className="text-xs text-slate-400">{soloConsultar ? 'Selecciona una barra de permiso para ver sus detalles.' : 'Selecciona un permiso para ver sus detalles o un día para abrir una solicitud.'}</p>}
        {!listado && escoltas.length > 0 && <p role="status">Cargando asignaciones…</p>}
        {listado?.error && <p role="status">No se pudieron cargar las asignaciones.</p>}
        {totalPersonal ? (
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
              {equiposVisibles.map(({ id: equipo, label, filas }) => (
              <tbody key={equipo}>
                <tr className="bg-slate-900/75">
                  <th scope="rowgroup" className="sticky left-0 border-b border-slate-700 bg-[#1e293b] px-3 py-2 text-left font-semibold text-slate-100">
                    {label} · {filas.length}
                  </th>
                  <td colSpan={fechas.length} className="border-b border-slate-700" />
                </tr>
                {filas.map(({ id, nombre, activo, tramos }) => (
                  <tr key={id} className="h-11">
                    <th scope="row" title={nombre} className="sticky left-0 z-[1] truncate border-b border-r border-[#333944] bg-[#23272e] px-3 text-left text-[#e7ecf3]">
                      <span className="block truncate">{nombre}</span>
                      {activo && <span className="block text-[10px] font-medium text-emerald-300">Trabajador activo</span>}
                    </th>
                    {tramos.flatMap((tramo) => (
                      alElegir && !tramo.permiso && tramo.estado !== 'activo'
                        ? Array.from({ length: tramo.dias }, (_, offset) => ({
                          ...tramo, inicio: tramo.inicio + offset, dias: 1,
                          uneAnterior: offset > 0, uneSiguiente: offset < tramo.dias - 1,
                        }))
                        : [tramo]
                    )).map(({ estado, inicio, dias, color, uneAnterior, uneSiguiente, permiso }) => {
                      const { texto, marca, barra } = ESTADOS[estado];
                      const fecha = fechas[inicio];
                      const tipo = permiso ? nombreTipoPermiso(permiso, tiposPermiso) : '';
                      const etiqueta = [nombre, texto, tipo, dias === 1 ? fecha : `${fecha} a ${fechas[inicio + dias - 1]}`].filter(Boolean).join(' · ');
                      const movible = alMover && permiso?.fecha_inicio === fecha;
                      const esActivo = estado === 'activo';
                      const contenido = esActivo ? (
                        <div className="relative min-h-8 rounded-md bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/20">
                          <span className="pointer-events-none absolute inset-0 z-[1] grid place-items-center truncate px-1 text-[10px] font-semibold text-emerald-300">
                            {dias >= 3 ? texto : marca}
                          </span>
                          {alElegir && !soloConsultar && <div className="grid" style={{ gridTemplateColumns: `repeat(${dias}, minmax(0, 1fr))` }}>
                            {fechas.slice(inicio, inicio + dias).map((dia) => (
                              <button key={dia} type="button" aria-label={`${nombre} · ${texto} · ${dia}`}
                                onClick={() => alElegir(id, dia)} className="min-h-8 min-w-0 rounded hover:bg-emerald-400/20 focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-emerald-300" />
                            ))}
                          </div>}
                        </div>
                      ) : permiso || estado === 'libre'
                        ? <span className={`block min-h-8 truncate px-1 py-2 font-bold text-slate-950 ${uneAnterior ? '' : 'rounded-l-md'} ${uneSiguiente ? '' : 'rounded-r-md'} ${barra || ''}`}
                            style={permiso ? undefined : { backgroundColor: COLORES_LIBRE[color % COLORES_LIBRE.length] }}>
                            {permiso ? tipo : dias === 1 && !uneAnterior && !uneSiguiente ? marca : null}
                          </span>
                        : <span className="text-slate-500">{marca}</span>;
                      return (
                        <td key={inicio} colSpan={dias} title={movible ? etiqueta + ' · Arrastra para mover' : etiqueta}
                          onDragOver={alMover ? (evento) => {
                            if (evento.dataTransfer.types.includes(TIPO_ARRASTRE)) evento.preventDefault();
                          } : undefined}
                          onDrop={alMover ? (evento) => {
                            const permisoId = evento.dataTransfer.getData(TIPO_ARRASTRE);
                            if (!permisoId) return;
                            evento.preventDefault();
                            const celda = evento.currentTarget.getBoundingClientRect();
                            const desplazamiento = Math.floor((evento.clientX - celda.left) / celda.width * dias) || 0;
                            alMover(permisoId, id, fechas[inicio + Math.max(0, Math.min(dias - 1, desplazamiento))]);
                          } : undefined}
                          className={`border-b border-[#333944] py-1 text-center ${uneAnterior ? '' : 'pl-0.5'} ${uneSiguiente ? '' : 'border-r pr-0.5'} ${fecha === hoy ? 'bg-[#30281f]' : 'bg-[#272c34]'} ${filtroEstado && filtroEstado !== estado ? 'opacity-40' : ''}`}>
                          {!esActivo && alElegir && (!soloConsultar || permiso) ? (
                            <button type="button" aria-label={etiqueta} draggable={Boolean(movible)}
                              onDragStart={movible ? (evento) => evento.dataTransfer.setData(TIPO_ARRASTRE, permiso.id) : undefined}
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
              ))}
            </table>
          </div>
        ) : <p className="text-sm text-slate-400">{escoltas.length ? 'No hay escoltas que coincidan con los filtros.' : 'No hay escoltas disponibles para el calendario.'}</p>}
      </div>
    </Card>
  );
}

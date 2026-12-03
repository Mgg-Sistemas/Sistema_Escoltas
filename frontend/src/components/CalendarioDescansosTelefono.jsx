import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronRight, ChevronLeft, UsersRound } from 'lucide-react';
import { Button, Card, Input, Select, useToast } from './ui.jsx';
import { categoriaEquipo, crearVarios, formatearFecha, hoyISO, nombreCompleto, TABLAS } from '../lib/data.js';
import { estadoLabel } from '../lib/constants.js';
import { descansoProgramado } from '../lib/rotacion.js';
import { tipoPermisoVigente } from '../lib/tiposPermiso.js';
import { CUPO_PERMISOS_GRUPO, maximoOcupado, permisoEnConflicto, permisoVigenteParaFechas } from '../lib/permisosFechas.js';

const semana = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const mesTexto = new Intl.DateTimeFormat('es-VE', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const normalizar = (valor) => valor.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es').trim();

export default function CalendarioDescansosTelefono({
  escoltas, permisos, tipos, mes, onMes, rotacion, grupoId, grupos, onGrupo, usuarioId,
  puedeSolicitar, puedeVerCupo, alGuardar, alVerPermiso, errorPersonal, cargandoPersonal,
}) {
  const toast = useToast();
  const [dia, setDia] = useState('');
  const [inicio, setInicio] = useState('');
  const [fin, setFin] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [gruposAbiertos, setGruposAbiertos] = useState({});
  const idLista = useId();
  const [marcados, setMarcados] = useState([]);
  const [tipo, setTipo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const detalle = useRef(null);
  useEffect(() => {
    if (dia) detalle.current?.scrollIntoView({ block: 'start' });
  }, [dia]);
  const primero = new Date(mes + '-01T00:00:00Z');
  const anio = primero.getUTCFullYear();
  const numeroMes = primero.getUTCMonth();
  const dias = new Date(Date.UTC(anio, numeroMes + 1, 0)).getUTCDate();
  const huecos = (primero.getUTCDay() + 6) % 7;
  const tiposVigentes = tipos.filter(tipoPermisoVigente);
  const tipoElegido = tiposVigentes.some(({ id }) => tipo === id) ? tipo : '';
  const personal = grupoId === 'todos' ? escoltas : escoltas.filter((e) => categoriaEquipo(e) === grupoId);
  const ids = new Set(personal.map(({ id }) => id));
  const vigentes = permisos.filter((p) => ids.has(p.escolta_id) && permisoVigenteParaFechas(p));
  const enFecha = (fecha) => vigentes.filter((p) => p.fecha_inicio <= fecha && (p.fecha_fin || p.fecha_inicio) >= fecha);
  const conflicto = (id) => inicio && fin && vigentes.find((p) => p.escolta_id === id && permisoEnConflicto(p, inicio, fin));
  const grupoPorId = new Map(personal.map((persona) => [persona.id, categoriaEquipo(persona)]));
  const cupos = new Map();
  if (puedeVerCupo && inicio && fin >= inicio) {
    for (const grupo of new Set(grupoPorId.values())) {
      const ocupados = maximoOcupado(vigentes.filter((p) => grupoPorId.get(p.escolta_id) === grupo), inicio, fin);
      const seleccionados = marcados.filter((id) => grupoPorId.get(id) === grupo).length;
      cupos.set(grupo, { disponibles: Math.max(0, CUPO_PERMISOS_GRUPO - ocupados), seleccionados });
    }
  }
  const excesoCupo = [...cupos.values()].some(({ disponibles, seleccionados }) => seleccionados > disponibles);
  const personas = personal.filter((e) =>
    normalizar([nombreCompleto(e), e.codigo, e.cedula].filter(Boolean).join(' ')).includes(normalizar(busqueda)));
  const integrantesPorGrupo = new Map();
  for (const persona of personas) {
    const id = grupoPorId.get(persona.id);
    if (!integrantesPorGrupo.has(id)) integrantesPorGrupo.set(id, []);
    integrantesPorGrupo.get(id).push(persona);
  }
  const grupoPorClave = new Map(grupos.map((grupo) => [grupo.id, grupo]));
  const ordenDeGrupos = new Set([...grupoPorClave.keys(), ...integrantesPorGrupo.keys()]);
  const permisosDia = dia ? enFecha(dia) : [];
  const programados = dia ? personal.filter((e) => e.estado === 'activo' &&
    descansoProgramado(rotacion, e.id, dia) === true && !permisosDia.some((p) => p.escolta_id === e.id)) : [];
  const hoy = hoyISO();
  const puedeMarcar = Boolean(dia && puedeSolicitar);
  const activos = new Set(personal.filter((persona) => persona.estado === 'activo').map((persona) => persona.id));
  const seleccionInvalida = marcados.some((id) => !activos.has(id) || conflicto(id));

  function elegir(fecha) {
    setDia(fecha);
    setInicio(fecha);
    setFin(fecha);
    setBusqueda('');
    setMarcados([]);
  }

  function cambiarInicio(fecha) {
    setInicio(fecha);
    if (!fecha) return;
    setDia(fecha);
    if (fecha.slice(0, 7) !== mes) onMes(fecha.slice(0, 7));
    if (!fin || fin === inicio) setFin(fecha);
  }

  function cambiarMes(paso) {
    onMes(new Date(Date.UTC(anio, numeroMes + paso, 1)).toISOString().slice(0, 7));
    elegir('');
  }

  async function guardar() {
    if (guardando || errorPersonal || !puedeSolicitar || !marcados.length || !tipoElegido || !inicio || !fin || fin < inicio) return;
    if (excesoCupo) {
      toast.warning('Reduce la selección a cuatro permisos simultáneos por grupo.');
      return;
    }
    if (seleccionInvalida) {
      toast.warning('Quita a quienes ya no están disponibles para el período.');
      return;
    }
    setGuardando(true);
    try {
      await crearVarios(TABLAS.permisos, [...marcados].sort().map((id) => ({
        escolta_id: id, tipo_id: tipoElegido, fecha_inicio: inicio, fecha_fin: fin,
        motivo: 'Solicitud desde el calendario', estado: 'pendiente', solicitado_por: usuarioId,
      })));
      toast.success(marcados.length === 1 ? 'Solicitud de permiso enviada' : marcados.length + ' solicitudes de permiso enviadas');
      setMarcados([]);
      await alGuardar();
    } catch (error) {
      toast.error('No se pudieron enviar las solicitudes', error.message);
    } finally {
      setGuardando(false);
    }
  }

  return <Card title="Calendario de descansos">
    <div className="space-y-4">
      <Select label="Grupo de personal" value={grupoId} disabled={guardando}
        options={grupos.map(({ id, label }) => ({ value: id, label }))} onChange={(e) => {
          onGrupo(e.target.value);
          setMarcados([]);
          setGruposAbiertos({});
        }} />
      <div className="flex items-center justify-between gap-2">
        <Button size="sm" variant="outline" aria-label="Mes anterior" disabled={guardando} onClick={() => cambiarMes(-1)}><ChevronLeft size={16} /></Button>
        <p className="text-center text-sm font-semibold capitalize" aria-live="polite">{mesTexto.format(primero)}</p>
        <Button size="sm" variant="outline" aria-label="Mes siguiente" disabled={guardando} onClick={() => cambiarMes(1)}><ChevronRight size={16} /></Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {semana.map((titulo) => <span key={titulo} className="py-1 text-[10px] font-semibold text-slate-400">{titulo}</span>)}
        {Array.from({ length: huecos }, (_, i) => <span key={'hueco-' + i} />)}
        {Array.from({ length: dias }, (_, i) => {
          const fecha = mes + '-' + String(i + 1).padStart(2, '0');
          const cantidad = enFecha(fecha).length;
          const libre = personal.some((e) => e.estado === 'activo' && descansoProgramado(rotacion, e.id, fecha) === true);
          return <button key={fecha} type="button" disabled={guardando} onClick={() => elegir(fecha)}
            aria-label={`${formatearFecha(fecha)}${cantidad ? ', ' + cantidad + ' permisos' : ''}${libre ? ', descansos de rotación' : ''}`}
            aria-current={fecha === hoy ? 'date' : undefined} aria-pressed={dia === fecha}
            className={`min-h-11 rounded-lg border text-xs font-semibold ${dia === fecha
              ? 'border-orange-400 bg-orange-500 text-slate-950' : fecha === hoy
                ? 'border-orange-400 text-orange-200' : 'border-slate-700 bg-slate-900/30'}`}>
            <span className="block">{i + 1}</span>
            {(cantidad > 0 || libre) && <span aria-hidden="true" className={`block text-[9px] ${dia === fecha ? '' : 'text-emerald-300'}`}>{cantidad || '•'}</span>}
          </button>;
        })}
      </div>
        <section ref={detalle} className="scroll-mt-3 space-y-3 border-t border-slate-700 pt-3" aria-label="Descansos y personal">
          {dia ? <h3 className="font-semibold">{formatearFecha(dia)}</h3>
            : <p className="text-sm text-slate-400">Toca un día para consultar o marcar a quienes solicitarán permiso.</p>}
          {permisosDia.map((permiso) => <Button key={permiso.id} size="sm" variant="outline" className="mr-1"
            onClick={() => alVerPermiso(permiso)}>{nombreCompleto(escoltas.find(({ id }) => id === permiso.escolta_id))} · {permiso.estado === 'aprobado' ? 'Aprobado' : 'Pendiente'}</Button>)}
          {programados.length > 0 && <p className="text-sm text-emerald-300">Descanso de rotación · {programados.map(nombreCompleto).join(', ')}</p>}
          {puedeMarcar && <>
            <div className="grid min-w-0 gap-2 sm:grid-cols-2">
              <Input label="Fecha de inicio" type="date" required value={inicio} disabled={guardando}
                onChange={(e) => cambiarInicio(e.target.value)} />
              <Input label="Fecha de fin" type="date" required min={inicio || undefined} value={fin} disabled={guardando}
                error={fin && inicio && fin < inicio ? 'La fecha de fin debe ser igual o posterior a la de inicio.' : undefined}
                onChange={(e) => setFin(e.target.value)} />
            </div>
            <div>
              <Select label="Tipo de permiso" value={tipoElegido} disabled={guardando}
                options={[{ value: '', label: 'Selecciona un tipo' }, ...tiposVigentes.map(({ id, nombre }) => ({ value: id, label: nombre }))]}
                onChange={(e) => setTipo(e.target.value)} />
            </div>
            <p className="text-xs text-slate-400">Hasta cuatro integrantes del mismo grupo por día, incluidos los permisos pendientes y aprobados.</p>
            {excesoCupo && <p role="alert" className="text-sm text-amber-300">La selección supera el cupo de algún grupo. Desmarca integrantes para continuar.</p>}
          </>}
          <h3 className="font-semibold">Personal del grupo</h3>
          {cargandoPersonal ? <p role="status" className="text-sm text-slate-400">Cargando personal…</p>
            : errorPersonal ? <div role="alert" className="space-y-2 text-sm">
            <p>No se pudo cargar el personal. {errorPersonal}</p>
            <Button size="sm" variant="outline" onClick={alGuardar}>Reintentar</Button>
          </div> : <>
          <Input label="Buscar personal" type="search" value={busqueda} onChange={(e) => {
            setBusqueda(e.target.value);
            setGruposAbiertos({});
          }} />
          <div className="space-y-2">
            {[...ordenDeGrupos].filter((id) => integrantesPorGrupo.has(id)).map((id) => {
              const integrantes = integrantesPorGrupo.get(id);
              const abierto = Object.hasOwn(gruposAbiertos, id) ? gruposAbiertos[id] : Boolean(busqueda.trim());
              const seleccionados = marcados.filter((personaId) => grupoPorId.get(personaId) === id).length;
              const panel = `${idLista}-${id}`;
              const grupo = grupoPorClave.get(id);
              const nombreGrupo = grupo?.label || id;
              const IconoGrupo = grupo?.icon || UsersRound;
              return <section key={id} className="overflow-hidden rounded-xl border border-slate-700">
                <h4>
                  <button type="button" aria-expanded={abierto} aria-controls={panel}
                    aria-label={`${abierto ? 'Ocultar' : 'Desplegar'} integrantes de ${nombreGrupo} (${integrantes.length})`}
                    onClick={() => setGruposAbiertos((actual) => ({ ...actual, [id]: !abierto }))}
                    className="flex min-h-12 w-full items-center gap-2 bg-[#303640] px-3 text-left text-sm hover:bg-[#39414c] sm:px-4">
                    <ChevronRight size={18} aria-hidden="true" className={`shrink-0 text-slate-300 ${abierto ? 'rotate-90' : ''}`} />
                    <IconoGrupo size={16} aria-hidden="true" className="shrink-0 text-orange-300" />
                    <span className="min-w-0 flex-1 break-words font-bold">{nombreGrupo}</span>
                    <span className="min-w-7 shrink-0 rounded-full bg-sky-950 px-2 py-0.5 text-center text-xs font-bold text-sky-100">{integrantes.length}</span>
                    {seleccionados > 0 && <span className="shrink-0 text-xs text-amber-300">{seleccionados} {seleccionados === 1 ? 'marcado' : 'marcados'}</span>}
                  </button>
                </h4>
                <ul id={panel} hidden={!abierto} className="divide-y divide-slate-700 px-3">
                  {integrantes.map((persona) => {
                    const marcado = marcados.includes(persona.id);
                    const bloqueado = Boolean(conflicto(persona.id));
                    const cupo = cupos.get(grupoPorId.get(persona.id));
                    const sinCupo = cupo && cupo.seleccionados >= cupo.disponibles;
                    const activo = persona.estado === 'activo';
                    return <li key={persona.id}><label className="flex min-h-11 items-center gap-3 py-2 text-sm">
                      {puedeMarcar && <input type="checkbox" checked={marcado} disabled={guardando || !marcado && (!activo || bloqueado || sinCupo)}
                        onChange={() => setMarcados((actual) => marcado ? actual.filter((id) => id !== persona.id) : [...actual, persona.id])} />}
                      <span>{nombreCompleto(persona)}{!activo
                        ? <span className="block text-xs text-slate-400">{estadoLabel(persona.estado)}</span> : bloqueado
                        ? <span className="block text-xs text-amber-300">Tiene un permiso solapado o consecutivo.</span>
                        : sinCupo && !marcado && <span className="block text-xs text-amber-300">Sin cupo disponible para su grupo en este rango.</span>}</span>
                    </label></li>;
                  })}
                </ul>
              </section>;
            })}
          </div>
            {!personas.length && <p className="text-sm text-slate-400">{busqueda.trim() ? 'No hay coincidencias para esta búsqueda.' : 'No hay personal disponible para el grupo seleccionado.'}</p>}
          </>}
          {puedeMarcar && (tiposVigentes.length > 0 ?
            <Button fullWidth loading={guardando} disabled={Boolean(errorPersonal) || !tipoElegido || !marcados.length || !inicio || !fin || fin < inicio || excesoCupo || seleccionInvalida} onClick={guardar}>
              Enviar {marcados.length} {marcados.length === 1 ? 'solicitud' : 'solicitudes'} de permiso
            </Button>
          : <p className="text-sm text-slate-400">El catálogo no tiene tipos de permiso disponibles.</p>)}
        </section>
    </div>
  </Card>;
}

import { apiFetch } from '../lib/api.js';
import { useOutletContext } from 'react-router-dom';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import {
  CalendarDays,
  CalendarRange,
  Filter,
  Pencil,
  Plus,
  Search,
  UserRound,
} from 'lucide-react';
import {
  SelectorBuscable,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  Select,
  useToast,
} from '../components/ui.jsx';
import { actualizar, categoriaEquipo, crear, aISOFecha, formatearFecha, listar, nombreCompleto, obtenerOCrearDestino, TABLAS } from '../lib/data.js';
import { estadoLabel, estadoTone, OPCIONES_ESTADO_ASIGNACION } from '../lib/constants.js';

const FORM_VACIO = {
  escolta_id: '',
  cliente_id: '',
  turno_id: '',
  fecha_inicio: '',
  fecha_fin: '',
  estado: 'planificada',
};

const nombreCliente = (cliente) => cliente?.nombre || cliente?.razon_social || cliente?.empresa || 'Destino sin nombre';
const nombreTurno = (turno) => turno?.nombre || turno?.descripcion || 'Turno sin nombre';

export default function Distribucion({ alCambiarReporte }) {
  const telefono = useOutletContext()?.telefono === true;
  const toast = useToast();
  const { role } = useAuth();
  const [nuevoDestino, setNuevoDestino] = useState(null);
  const [guardandoDestino, setGuardandoDestino] = useState(false);
  const [asignaciones, setAsignaciones] = useState([]);
  const [escoltas, setEscoltas] = useState([]);
  const [equipos, setEquipos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [turnos, setTurnos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEscolta, setFiltroEscolta] = useState('todos');
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [modal, setModal] = useState(false);
  const [confirmarRetiro, setConfirmarRetiro] = useState(false);
  const [editando, setEditando] = useState(null);
  const [formulario, setFormulario] = useState(FORM_VACIO);
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [mostrarAsignacionesMobile, setMostrarAsignacionesMobile] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const resultados = await Promise.allSettled([
        listar(TABLAS.asignaciones, { ordenarPor: 'fecha_inicio', ascendente: false }),
        listar(TABLAS.escoltas, { ordenarPor: 'nombres', ascendente: true }),
        listar(TABLAS.clientes, { ordenarPor: 'nombre', ascendente: true }),
        listar(TABLAS.turnos, { ordenarPor: 'nombre', ascendente: true }),
        apiFetch('/escoltas/categorias'),
      ]);

      if (resultados[4].status === 'fulfilled') setEquipos(resultados[4].value);
      const nombres = ['asignaciones', 'escoltas', 'destinos', 'turnos'];
      resultados.slice(0, 4).forEach((resultado, indice) => {
        if (resultado.status === 'fulfilled') {
          const setters = [setAsignaciones, setEscoltas, setClientes, setTurnos];
          setters[indice](resultado.value);
        } else {
          toast.error(`No se pudo cargar ${nombres[indice]}`, resultado.reason?.message);
        }
      });
    } finally {
      setCargando(false);
    }
  }, [toast]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useRealtimeRecarga(cargar, { tablas: ['asignaciones', 'escoltas', 'clientes', 'turnos', 'ajustes_sistema'] });

  const mapas = useMemo(() => ({
    escoltas: Object.fromEntries(escoltas.map((item) => [item.id, item])),
    clientes: Object.fromEntries(clientes.map((item) => [item.id, item])),
    turnos: Object.fromEntries(turnos.map((item) => [item.id, item])),
  }), [escoltas, clientes, turnos]);

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return asignaciones.filter((asignacion) => {
      const escolta = mapas.escoltas[asignacion.escolta_id];
      const cliente = mapas.clientes[asignacion.cliente_id];
      const turno = mapas.turnos[asignacion.turno_id];
      const coincideTexto = !texto || [
        nombreCompleto(escolta), nombreCliente(cliente), nombreTurno(turno),
      ].some((valor) => String(valor).toLowerCase().includes(texto));
      const coincideEscolta = filtroEscolta === 'todos' || asignacion.escolta_id === filtroEscolta;
      const coincideEstado = filtroEstado === 'todos' || asignacion.estado === filtroEstado;
      return coincideTexto && coincideEscolta && coincideEstado;
    });
  }, [asignaciones, mapas, busqueda, filtroEscolta, filtroEstado]);

  const agrupadas = useMemo(() => {
    const grupos = {};
    filtradas.forEach((asignacion) => {
      const clave = asignacion.escolta_id || 'sin-escolta';
      if (!grupos[clave]) grupos[clave] = [];
      grupos[clave].push(asignacion);
    });
    return Object.entries(grupos).map(([id, lista]) => ({
      id,
      escolta: mapas.escoltas[id],
      lista: lista.sort((a, b) => String(a.fecha_inicio || '').localeCompare(String(b.fecha_inicio || ''))),
    }));
  }, [filtradas, mapas]);


  const abrirNuevo = () => {
    setEditando(null);
    setConfirmarRetiro(false);
    setNuevoDestino(null);
    setFormulario({ ...FORM_VACIO, fecha_inicio: aISOFecha() });
    setErrores({});
    setModal(true);
  };

  const abrirEdicion = (asignacion) => {
    setEditando(asignacion);
    setConfirmarRetiro(false);
    setNuevoDestino(null);
    setFormulario({
      escolta_id: asignacion.escolta_id || '',
      cliente_id: asignacion.cliente_id || '',
      turno_id: asignacion.turno_id || '',
      fecha_inicio: asignacion.fecha_inicio || '',
      fecha_fin: asignacion.fecha_fin || '',
      estado: asignacion.estado || 'activo',
    });
    setErrores({});
    setModal(true);
  };

  const cambiar = (campo, valor) => setFormulario((actual) => ({ ...actual, [campo]: valor }));

  const cambiarEscolta = (id) => {
    const destinoDe = (escoltaId) => {
      if (!escoltaId) return '';
      const categoria = categoriaEquipo(mapas.escoltas[escoltaId]);
      const destino = equipos.find((equipo) => equipo.id === categoria)?.destino?.id;
      return mapas.clientes[destino] ? destino : '';
    };
    setFormulario((actual) => ({
      ...actual, escolta_id: id,
      cliente_id: !editando && (!actual.cliente_id || actual.cliente_id === destinoDe(actual.escolta_id))
        ? (id ? destinoDe(id) : '') : actual.cliente_id,
    }));
  };

  const guardarDestino = async () => {
    const nombre = nuevoDestino?.trim().toUpperCase();
    if (!nombre || guardandoDestino || role !== 'admin') return;
    setGuardandoDestino(true);
    try {
      const { destino, existente } = await obtenerOCrearDestino(clientes, nombre);
      setClientes((actuales) => [...actuales.filter(({ id }) => id !== destino.id), destino]
        .sort((a, b) => nombreCliente(a).localeCompare(nombreCliente(b), 'es')));
      cambiar('cliente_id', destino.id);
      setErrores((actuales) => ({ ...actuales, cliente_id: undefined }));
      setNuevoDestino(null);
      toast.success(existente ? 'Destino seleccionado' : 'Destino registrado');
    } catch (error) {
      toast.error('No se pudo registrar el destino', error.message);
    } finally {
      setGuardandoDestino(false);
    }
  };

  const guardar = async () => {
    const nuevosErrores = {};
    if (!formulario.escolta_id) nuevosErrores.escolta_id = 'Selecciona el escolta.';
    if (!formulario.cliente_id) nuevosErrores.cliente_id = 'Selecciona a quién se asigna.';
    if (!formulario.fecha_inicio) nuevosErrores.fecha_inicio = 'Indica la fecha de inicio.';
    if (formulario.fecha_fin && formulario.fecha_inicio && formulario.fecha_fin < formulario.fecha_inicio) {
      nuevosErrores.fecha_fin = 'La fecha de fin no puede ser anterior al inicio.';
    }
    if (Object.keys(nuevosErrores).length) {
      setErrores(nuevosErrores);
      toast.warning('Completa los datos marcados');
      return;
    }

    const valores = {
      escolta_id: formulario.escolta_id,
      cliente_id: formulario.cliente_id,
      turno_id: formulario.turno_id || null,
      fecha_inicio: formulario.fecha_inicio,
      fecha_fin: formulario.fecha_fin || null,
      estado: formulario.estado,
    };

    try {
      setGuardando(true);
      if (editando) {
        await actualizar(TABLAS.asignaciones, editando.id, valores);
        toast.success('Asignación actualizada');
      } else {
        await crear(TABLAS.asignaciones, valores);
        toast.success('Asignación creada', 'El escolta ya aparece en la distribución.');
      }
      setModal(false);
      await cargar();
    } catch (error) {
      toast.error('No se pudo guardar la asignación', error.message);
    } finally {
      setGuardando(false);
    }
  };

  const cambiarEstado = async (asignacion, estado) => {
    try {
      await actualizar(TABLAS.asignaciones, asignacion.id, { estado });
      toast.success('Estado actualizado', `La asignación ahora está ${estadoLabel(estado).toLowerCase()}.`);
      await cargar();
    } catch (error) {
      toast.error('No se pudo cambiar el estado', error.message);
    }
  };

  const retirarAsignacion = async () => {
    if (!editando || guardando || !['admin', 'supervisor'].includes(role)) return;
    setGuardando(true);
    try {
      await actualizar(TABLAS.asignaciones, editando.id, { estado: 'cancelada' });
      setModal(false);
      setConfirmarRetiro(false);
      toast.success('Asignación cancelada');
      await cargar();
    } catch (error) {
      toast.error('No se pudo retirar la asignación', error.message);
    } finally {
      setGuardando(false);
    }
  };


  const selectorEstado = (asignacion) => (
    <SelectorBuscable nombre="estado de la asignacion"
      value={asignacion.estado || 'activo'}
      onChange={(evento) => cambiarEstado(asignacion, evento.target.value)}
      aria-label={`Estado de la asignación de ${nombreCompleto(mapas.escoltas[asignacion.escolta_id])}`}
      className="min-h-9 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-slate-200 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
    >
      {OPCIONES_ESTADO_ASIGNACION.map((opcion) => (
        <option key={opcion.value} value={opcion.value}>{opcion.label}</option>
      ))}
    </SelectorBuscable>
  );

  useEffect(() => {
    alCambiarReporte({ cargando, filas: filtradas.map((r) => ['Asignación', nombreCompleto(mapas.escoltas[r.escolta_id]), nombreCliente(mapas.clientes[r.cliente_id]), nombreTurno(mapas.turnos[r.turno_id]), r.fecha_inicio, r.fecha_fin, estadoLabel(r.estado)]) });
  }, [alCambiarReporte, cargando, filtradas, mapas]);

  return (
    <div className="space-y-6">
      {/* Vista resumida de acción rápida para teléfonos */}
      <div className={telefono ? 'space-y-3' : 'space-y-3 md:hidden'}>
        <div className="rounded-2xl border border-slate-800 bg-[#161a22] p-4 shadow-md space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#ff8a00]" />
              <span className="text-xs font-black uppercase text-slate-200">Turnos y Distribución</span>
            </div>
            <span className="text-xs font-bold text-slate-400">
              {asignaciones.filter((a) => a.estado === 'activo').length} activas
            </span>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Personal en Guardia</span>
              <strong className="text-sm font-black text-white">{agrupadas.length} asignados</strong>
            </div>
            <Button size="sm" variant="primary" leftIcon={Plus} onClick={abrirNuevo}>
              Nueva Asignación
            </Button>
          </div>
        </div>

        {/* Botón para desplegar asignaciones y filtros bajo demanda en teléfonos */}
        <button
          type="button"
          onClick={() => setMostrarAsignacionesMobile((prev) => !prev)}
          className="w-full flex items-center justify-between p-3.5 rounded-xl border border-slate-800 bg-[#14171c] hover:bg-slate-800/80 text-xs font-bold text-slate-200 shadow-sm transition-all"
        >
          <span className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#ff8a00]" />
            {mostrarAsignacionesMobile ? 'Ocultar asignaciones' : `Ver asignaciones (${filtradas.length})`}
          </span>
          <span className="text-slate-400 font-mono text-xs">{mostrarAsignacionesMobile ? '▲ Ocultar' : '▼ Expandir'}</span>
        </button>
      </div>

      {/* Contenedor completo: visible en desktop (md:block) o bajo demanda en móvil */}
      <div className={mostrarAsignacionesMobile ? 'space-y-6 block' : (telefono ? 'hidden' : 'hidden md:block') + ' space-y-6'}>
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-100">Distribución</h2>
          </div>
          <Button size="lg" leftIcon={Plus} onClick={abrirNuevo} className="self-start">
            Nueva asignación
          </Button>
        </header>

      <Card
        title="Filtros de asignaciones"
        subtitle="Encuentra una asignación rápidamente"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="relative xl:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value.toLocaleUpperCase("es"))}
              placeholder="Buscar escolta, destino o turno…"
              aria-label="Buscar asignaciones"
              className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-900/80 pl-10 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div className="relative">
            <UserRound className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-slate-400" aria-hidden="true" />
            <SelectorBuscable nombre="escoltas"
              value={filtroEscolta}
              onChange={(evento) => setFiltroEscolta(evento.target.value)}
              aria-label="Filtrar por escolta"
              className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-900/80 pl-10 pr-3 text-sm text-slate-100 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="todos">Todos los escoltas</option>
              {escoltas.map((escolta) => (
                <option key={escolta.id} value={escolta.id}>{nombreCompleto(escolta)}</option>
              ))}
            </SelectorBuscable>
          </div>
          <div className="relative">
            <Filter className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-slate-400" aria-hidden="true" />
            <SelectorBuscable nombre="estados"
              value={filtroEstado}
              onChange={(evento) => setFiltroEstado(evento.target.value)}
              aria-label="Filtrar por estado"
              className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-900/80 pl-10 pr-3 text-sm text-slate-100 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="todos">Todos los estados</option>
              {OPCIONES_ESTADO_ASIGNACION.map((opcion) => (
                <option key={opcion.value} value={opcion.value}>{opcion.label}</option>
              ))}
            </SelectorBuscable>
          </div>
        </div>
      </Card>

      <Card
        title="Asignaciones por escolta"
        subtitle={`${filtradas.length} ${filtradas.length === 1 ? 'asignación' : 'asignaciones'} visibles`}
      >
        {cargando ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }, (_, indice) => <div key={indice} className="h-20 animate-pulse rounded-xl bg-slate-800" />)}
          </div>
        ) : !filtradas.length ? (
          <div className="rounded-2xl border border-dashed border-slate-700 bg-[#0e1217]/50 px-6 py-12 text-center">
            <CalendarRange className="mx-auto h-8 w-8 text-brand-400" aria-hidden="true" />
            <h3 className="mt-3 font-bold text-slate-100">No hay asignaciones para estos filtros</h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
              Prueba quitando filtros o crea una asignación nueva para definir a quién asignar un escolta.
            </p>
            <Button className="mt-5" leftIcon={Plus} onClick={abrirNuevo}>Nueva asignación</Button>
          </div>
        ) : (
          <div className="space-y-4">
            {agrupadas.map((grupo) => (
              <div key={grupo.id} className="rounded-2xl border border-slate-800 bg-[#161b22]/70 p-4">
                <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-950/60 text-xs font-bold text-brand-300 ring-1 ring-brand-500/30">
                    {nombreCompleto(grupo.escolta).split(' ').map((p) => p[0]).slice(0, 2).join('')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-100">{nombreCompleto(grupo.escolta)}</p>
                    <p className="text-xs text-slate-400">{grupo.lista.length} {grupo.lista.length === 1 ? 'asignación' : 'asignaciones'}</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {grupo.lista.map((asignacion) => (
                    <div key={asignacion.id} className="rounded-xl border border-slate-800 bg-[#0e1217] p-4 shadow-card">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-100">{nombreCliente(mapas.clientes[asignacion.cliente_id])}</p>
                          <p className="mt-0.5 text-xs text-slate-400">{nombreTurno(mapas.turnos[asignacion.turno_id])}</p>
                        </div>
                        <Badge tone={estadoTone(asignacion.estado)}>{estadoLabel(asignacion.estado)}</Badge>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                        <span><strong>Desde:</strong> {formatearFecha(asignacion.fecha_inicio)}</span>
                        <span><strong>Hasta:</strong> {asignacion.fecha_fin ? formatearFecha(asignacion.fecha_fin) : 'Sin fecha fin'}</span>
                      </div>
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
                        {selectorEstado(asignacion)}
                        <Button variant="ghost" size="sm" leftIcon={Pencil} onClick={() => abrirEdicion(asignacion)}>Editar</Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      </div>

      <Modal
        open={modal}
        onClose={() => { if (!guardandoDestino && !guardando) setModal(false); }}
        title={editando ? 'Editar asignación' : 'Nueva asignación'}
        description="Selecciona el escolta, el destino, el turno y las fechas."
        size="lg"
        footer={
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button onClick={guardar} loading={guardando} disabled={nuevoDestino !== null || confirmarRetiro} fullWidth className="sm:w-auto">
              {editando ? 'Guardar cambios' : 'Crear asignación'}
            </Button>
            <Button variant="outline" onClick={() => setModal(false)} disabled={guardando || guardandoDestino} fullWidth className="sm:w-auto">Cancelar</Button>
            {editando && editando.estado !== 'cancelada' && ['admin', 'supervisor'].includes(role) && (
              <Button variant={confirmarRetiro ? 'danger' : 'outline'} disabled={guardando || guardandoDestino}
                onClick={confirmarRetiro ? retirarAsignacion : () => setConfirmarRetiro(true)} fullWidth className="sm:w-auto">
                {confirmarRetiro ? 'Confirmar cancelación' : 'Cancelar asignación'}
              </Button>
            )}
            {confirmarRetiro && (
              <Button variant="outline" disabled={guardando} onClick={() => setConfirmarRetiro(false)}>Volver a editar</Button>
            )}
          </div>
        }
      >
        {confirmarRetiro && <p role="status" className="mb-4 text-sm">
          Se cancelará la asignación completa, con todas sus fechas. Podrás consultarla en el historial de asignaciones.
        </p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Escolta" required value={formulario.escolta_id} error={errores.escolta_id}
            onChange={(evento) => cambiarEscolta(evento.target.value)}
          >
            <option value="">Selecciona un escolta</option>
            {escoltas.map((escolta) => (
              <option key={escolta.id} value={escolta.id}>{nombreCompleto(escolta)} · {escolta.codigo || '—'}</option>
            ))}
          </Select>
          <div className="space-y-3">
            <Select
              label="Asignado a:" required value={formulario.cliente_id} error={errores.cliente_id}
              onChange={(evento) => cambiar('cliente_id', evento.target.value)}
            >
              <option value="">Selecciona un destino</option>
              {clientes.map((cliente) => (
                <option key={cliente.id} value={cliente.id}>{nombreCliente(cliente)}</option>
              ))}
            </Select>
            {role === 'admin' && (nuevoDestino === null ? (
              <Button size="sm" variant="outline" leftIcon={Plus} onClick={() => setNuevoDestino('')} disabled={guardando}>
                Añadir destino
              </Button>
            ) : (
              <div className="space-y-2">
                <Input label="Nombre del destino" maxLength={120} value={nuevoDestino} disabled={guardandoDestino}
                  onChange={(evento) => setNuevoDestino(evento.target.value)} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={guardarDestino} loading={guardandoDestino} disabled={!nuevoDestino.trim()}>
                    Guardar destino
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setNuevoDestino(null)} disabled={guardandoDestino}>
                    Cancelar alta
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <Select
            label="Turno" value={formulario.turno_id}
            onChange={(evento) => cambiar('turno_id', evento.target.value)}
            help={turnos.length ? undefined : 'Configura turnos en la base de datos para poder seleccionarlos.'}
          >
            <option value="">Sin turno definido</option>
            {turnos.map((turno) => (
              <option key={turno.id} value={turno.id}>{nombreTurno(turno)}</option>
            ))}
          </Select>
          <Select
            label="Estado" value={formulario.estado} options={OPCIONES_ESTADO_ASIGNACION}
            onChange={(evento) => cambiar('estado', evento.target.value)}
          />
          <Input
            label="Fecha de inicio" type="date" required value={formulario.fecha_inicio} error={errores.fecha_inicio}
            onChange={(evento) => cambiar('fecha_inicio', evento.target.value)}
          />
          <Input
            label="Fecha de fin" type="date" value={formulario.fecha_fin} error={errores.fecha_fin}
            onChange={(evento) => cambiar('fecha_fin', evento.target.value)}
            help="Déjala vacía si la asignación es indefinida."
          />
        </div>
        <Field label="Resumen" help="Revisa que el rango de fechas y el escolta sean correctos antes de guardar.">
          <p className="rounded-xl border border-slate-800 bg-[#0e1217]/60 p-3 text-sm text-slate-300">
            {formulario.escolta_id ? nombreCompleto(mapas.escoltas[formulario.escolta_id]) : 'Escolta sin seleccionar'} →{' '}
            {formulario.cliente_id ? nombreCliente(mapas.clientes[formulario.cliente_id]) : 'Destino sin seleccionar'}
          </p>
        </Field>
      </Modal>
    </div>
  );
}

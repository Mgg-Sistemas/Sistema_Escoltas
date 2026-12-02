import { useAccionRapida } from '../hooks/useAccionRapida.js';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import {
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  Filter,
  MessageCircle,
  Plus,
  Search,
  XCircle,
} from 'lucide-react';
import CalendarioDescansos from '../components/CalendarioDescansos.jsx';
import DataTable from '../components/DataTable.jsx';
import {
  SelectorBuscable,
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Textarea,
  useToast,
} from '../components/ui.jsx';
import { api, apiFetch } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { crear, formatearFecha, listar, nombreCompleto, TABLAS } from '../lib/data.js';
import { fechaRotacion } from '../lib/rotacion.js';
import { estadoLabel, estadoTone, OPCIONES_ESTADO_PERMISO } from '../lib/constants.js';

const FORM_VACIO = {
  escolta_id: '',
  tipo_id: '',
  fecha_inicio: '',
  fecha_fin: '',
  motivo: '',
};

const nombreTipo = (tipo) => tipo?.nombre || tipo?.descripcion || 'Tipo sin nombre';

function finPermiso(inicio, duracion) {
  if (duracion !== 'mes') return fechaRotacion(inicio, duracion - 1);
  const fecha = new Date(inicio + 'T00:00:00Z');
  const ultimoDia = new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth() + 2, 0)).getUTCDate();
  const dia = fecha.getUTCDate();
  fecha.setUTCDate(1);
  fecha.setUTCMonth(fecha.getUTCMonth() + 1);
  fecha.setUTCDate(Math.min(dia, ultimoDia));
  return fechaRotacion(fecha.toISOString().slice(0, 10), dia > ultimoDia ? 0 : -1);
}

export default function Permisos({ rotacion, mostrarSolicitudes }) {
  const { role, user } = useAuth();
  const toast = useToast();
  const puedeRevisar = ['admin', 'supervisor'].includes(role);
  const puedeSolicitar = ['admin', 'supervisor', 'escolta'].includes(role);

  const [permisos, setPermisos] = useState([]);
  const [tipos, setTipos] = useState([]);
  const [escoltas, setEscoltas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [permisoCalendario, setPermisoCalendario] = useState(null);
  const [modalSolicitud, setModalSolicitud] = useState(false);
  const [formulario, setFormulario] = useState(FORM_VACIO);
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [revision, setRevision] = useState(null);
  const [notasRevision, setNotasRevision] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const resultados = await Promise.allSettled([
        listar(TABLAS.permisos, { ordenarPor: 'fecha_inicio', ascendente: false }),
        listar(TABLAS.tiposPermiso, { ordenarPor: 'nombre', ascendente: true }),
        listar(TABLAS.escoltas, { ordenarPor: 'nombres', ascendente: true }),
      ]);

      const escoltasCargadas = resultados[2].status === 'fulfilled' ? resultados[2].value : [];
      if (resultados[0].status === 'fulfilled') {
        const datos = resultados[0].value;
        const propio = role === 'escolta' ? escoltasCargadas.find((item) => item.user_id === user?.id) : null;
        setPermisos(role === 'escolta' ? datos.filter((permiso) => permiso.escolta_id === propio?.id) : datos);
      } else {
        toast.error('No se pudo cargar la lista de permisos', resultados[0].reason?.message);
      }
      if (resultados[1].status === 'fulfilled') setTipos(resultados[1].value);
      if (resultados[2].status === 'fulfilled') {
        setEscoltas(role === 'escolta' ? escoltasCargadas.filter((item) => item.user_id === user?.id) : escoltasCargadas);
      }
    } finally {
      setCargando(false);
    }
  }, [role, user?.id, toast]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useRealtimeRecarga(cargar, { tablas: ['permisos', 'tipos_permiso', 'escoltas'] });

  const mapas = useMemo(() => ({
    escoltas: Object.fromEntries(escoltas.map((item) => [item.id, item])),
    tipos: Object.fromEntries(tipos.map((item) => [item.id, item])),
  }), [escoltas, tipos]);

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return permisos.filter((permiso) => {
      const escolta = mapas.escoltas[permiso.escolta_id];
      const tipo = mapas.tipos[permiso.tipo_id];
      const coincideTexto = !texto || [
        nombreCompleto(escolta), nombreTipo(tipo), permiso.motivo,
      ].some((valor) => String(valor || '').toLowerCase().includes(texto));
      const coincideEstado = filtroEstado === 'todos' || permiso.estado === filtroEstado;
      return coincideTexto && coincideEstado;
    });
  }, [permisos, mapas, busqueda, filtroEstado]);

  const abrirSolicitud = ({ escoltaId, fecha } = {}) => {
    const propio = escoltas.find((escolta) => escolta.user_id === user?.id);
    if (role === 'escolta' && !propio) {
      if (solicitarPermiso.abierta) solicitarPermiso.cerrar();
      toast.warning('No encontramos tu ficha de escolta', 'Pide al administrador que relacione tu usuario con tu ficha.');
      return;
    }
    setFormulario({ ...FORM_VACIO, escolta_id: role === 'escolta' ? propio.id : escoltaId || '', fecha_inicio: fecha || '' });
    setErrores({});
    setModalSolicitud(true);
  };

  const proximosDescansos = useAccionRapida('proximos-descansos', true);
  const solicitarPermiso = useAccionRapida('solicitar-permiso', puedeSolicitar, cargando ? undefined : abrirSolicitud);
  const cerrarSolicitud = () => {
    setModalSolicitud(false);
    if (solicitarPermiso.abierta) solicitarPermiso.cerrar();
  };
  const seleccionarDia = (escoltaId, fecha) => {
    const existente = permisos.find((permiso) => permiso.escolta_id === escoltaId
      && ['pendiente', 'aprobado'].includes(permiso.estado)
      && permiso.fecha_inicio <= fecha && (permiso.fecha_fin || permiso.fecha_inicio) >= fecha);
    if (proximosDescansos.abierta) proximosDescansos.cerrar();
    if (existente) setPermisoCalendario({ permiso: existente, inicio: existente.fecha_inicio, fin: existente.fecha_fin || '' });
    else abrirSolicitud({ escoltaId, fecha });
  };
  const moverPermiso = (id, escoltaId, fecha) => {
    const permiso = permisos.find((fila) => String(fila.id) === id && fila.escolta_id === escoltaId
      && ['pendiente', 'aprobado'].includes(fila.estado));
    if (!puedeRevisar || !permiso || permiso.fecha_inicio === fecha) return;
    const duracion = permiso.fecha_fin ? (Date.parse(permiso.fecha_fin) - Date.parse(permiso.fecha_inicio)) / 86_400_000 : 0;
    if (proximosDescansos.abierta) proximosDescansos.cerrar();
    setPermisoCalendario({ permiso, inicio: fecha, fin: permiso.fecha_fin ? fechaRotacion(fecha, duracion) : '' });
  };
  const guardarFechas = async () => {
    if (!puedeRevisar || !permisoCalendario?.inicio || guardando) return;
    const { permiso, inicio, fin } = permisoCalendario;
    setGuardando(true);
    try {
      await apiFetch(`/permisos/${permiso.id}/fechas`, {
        method: 'PATCH', body: { fecha_inicio: inicio, fecha_fin: fin || inicio, fecha_inicio_anterior: permiso.fecha_inicio,
          fecha_fin_anterior: permiso.fecha_fin || null },
      });
      setPermisoCalendario(null);
      await cargar();
      toast.success('Fechas actualizadas');
    } catch (error) {
      toast.error('No se pudieron cambiar las fechas', error.message);
    } finally {
      setGuardando(false);
    }
  };
  const calendario = (!cargando || escoltas.length > 0)
    ? <CalendarioDescansos escoltas={escoltas} permisos={permisos} rotacion={rotacion}
      alElegir={puedeSolicitar ? seleccionarDia : undefined} alMover={puedeRevisar ? moverPermiso : undefined} />
    : null;

  const cambiar = (campo, valor) => setFormulario((actual) => ({ ...actual, [campo]: valor }));

  const guardarSolicitud = async () => {
    const nuevosErrores = {};
    if (!formulario.escolta_id) nuevosErrores.escolta_id = 'Selecciona el escolta solicitante.';
    if (!formulario.tipo_id) nuevosErrores.tipo_id = 'Selecciona el tipo de permiso.';
    if (!formulario.fecha_inicio) nuevosErrores.fecha_inicio = 'Indica la fecha de inicio.';
    if (!formulario.motivo.trim()) nuevosErrores.motivo = 'Explica brevemente el motivo.';
    if (formulario.fecha_fin && formulario.fecha_inicio && formulario.fecha_fin < formulario.fecha_inicio) {
      nuevosErrores.fecha_fin = 'La fecha de fin no puede ser anterior al inicio.';
    }
    if (Object.keys(nuevosErrores).length) {
      setErrores(nuevosErrores);
      toast.warning('Revisa los campos marcados');
      return;
    }

    const valores = {
      escolta_id: formulario.escolta_id,
      tipo_id: formulario.tipo_id,
      fecha_inicio: formulario.fecha_inicio,
      fecha_fin: formulario.fecha_fin || formulario.fecha_inicio,
      motivo: formulario.motivo.trim(),
      estado: 'pendiente',
      solicitado_por: user?.id ?? null,
      notas_revision: null,
    };

    try {
      setGuardando(true);
      await crear(TABLAS.permisos, valores);
      toast.success('Solicitud enviada', 'Quedó pendiente de revisión por supervisor o administración.');
      cerrarSolicitud();
      await cargar();
    } catch (error) {
      toast.error('No se pudo registrar la solicitud', error.message);
    } finally {
      setGuardando(false);
    }
  };

  const abrirRevision = (permiso, estado) => {
    setRevision({ permiso, estado });
    setNotasRevision('');
  };

  const confirmarRevision = async () => {
    if (!revision) return;
    if (revision.estado === 'rechazado' && !notasRevision.trim()) {
      toast.warning('Agrega el motivo del rechazo', 'El escolta necesita saber por qué no se aprobó.');
      return;
    }
    try {
      setGuardando(true);
      await api.revisarPermiso(revision.permiso.id, revision.estado, notasRevision.trim());
      toast.success(
        revision.estado === 'aprobado' ? 'Permiso aprobado' : 'Permiso rechazado',
        'La decisión quedó registrada con la nota de revisión.',
      );
      setRevision(null);
      await cargar();
    } catch (error) {
      toast.error('No se pudo registrar la revisión', error.message);
    } finally {
      setGuardando(false);
    }
  };

  const columnas = [
    {
      key: 'escolta',
      label: 'Escolta',
      primary: true,
      render: (fila) => (
        <div className="min-w-0">
          <p className="truncate font-bold text-slate-100">{nombreCompleto(mapas.escoltas[fila.escolta_id])}</p>
          <p className="text-xs text-slate-400">{nombreTipo(mapas.tipos[fila.tipo_id])}</p>
          {fila.motivo && (
            <p className="mt-1 line-clamp-2 text-xs text-amber-200/90 md:hidden">
              <strong className="text-slate-300">Motivo:</strong> {fila.motivo}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'fechas',
      label: 'Periodo',
      render: (fila) => (
        <span>
          {formatearFecha(fila.fecha_inicio)}
          {fila.fecha_fin ? ` → ${formatearFecha(fila.fecha_fin)}` : ''}
        </span>
      ),
    },
    {
      key: 'motivo',
      label: 'Motivo y revisión',
      render: (fila) => (
        <div className="max-w-xs space-y-0.5 text-xs">
          <p className="text-slate-200">{fila.motivo || 'Sin motivo registrado'}</p>
          {fila.notas_revision && (
            <p className="text-slate-400">
              <strong className="text-slate-300">Revisión:</strong> {fila.notas_revision}
            </p>
          )}
        </div>
      ),
    },
    { key: 'estado', label: 'Estado', render: (fila) => <Badge tone={estadoTone(fila.estado)}>{estadoLabel(fila.estado)}</Badge> },
  ];

  const pendientes = filtrados.filter((permiso) => permiso.estado === 'pendiente').length;


  return (
    <div className="space-y-6">
      {proximosDescansos.abierta ? (
        <Modal open title="Próximos descansos" size="xl"
          onClose={proximosDescansos.cerrar} onBack={proximosDescansos.volver}>
          {calendario || <p role="status">Cargando calendario…</p>}
        </Modal>
      ) : !mostrarSolicitudes && calendario}

      {mostrarSolicitudes && <div className="space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-end">
          {puedeSolicitar && (
            <Button size="lg" leftIcon={Plus} onClick={abrirSolicitud} className="self-start">
              Solicitar permiso
            </Button>
          )}
        </header>

        {pendientes > 0 && puedeRevisar && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-950/40 p-4 text-amber-200">
            <CalendarClock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-amber-100">{pendientes} {pendientes === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'}</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-200/90">Respóndelas a la brevedad para que el escolta pueda planificar su jornada.</p>
            </div>
          </div>
        )}

        <Card
          title="Solicitudes registradas"
          subtitle={`${filtrados.length} ${filtrados.length === 1 ? 'resultado' : 'resultados'}`}
        >
          <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value.toLocaleUpperCase("es"))}
                placeholder="Buscar por escolta, tipo o motivo…"
                aria-label="Buscar permisos"
                className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-900/80 pl-10 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
            </div>
            <div className="relative">
              <Filter className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-slate-400" aria-hidden="true" />
              <SelectorBuscable nombre="estados de permisos"
                value={filtroEstado}
                onChange={(evento) => setFiltroEstado(evento.target.value)}
                aria-label="Filtrar permisos por estado"
                className="min-h-11 w-full rounded-xl border border-slate-700 bg-slate-900/80 pl-10 pr-3 text-sm text-slate-100 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              >
                <option value="todos">Todos los estados</option>
                {OPCIONES_ESTADO_PERMISO.map((opcion) => (
                  <option key={opcion.value} value={opcion.value}>{opcion.label}</option>
                ))}
              </SelectorBuscable>
            </div>
          </div>

          <DataTable
            columns={columnas}
            data={filtrados}
            loading={cargando}
            emptyTitle="No hay solicitudes por aquí"
            emptyDescription={busqueda || filtroEstado !== 'todos'
              ? 'Cambia los filtros para ver otras solicitudes.'
              : 'Cuando se solicite un permiso aparecerá aquí con su estado.'}
            emptyActionLabel={puedeSolicitar && !busqueda && filtroEstado === 'todos' ? 'Solicitar el primero' : undefined}
            onEmptyAction={puedeSolicitar ? abrirSolicitud : undefined}
            emptyIcon={FileCheck2}
            actions={(fila) => (
              <>
                {fila.estado === 'aprobado' && (
                  <Button variant="outline" size="sm" leftIcon={MessageCircle} onClick={() => {
                    const persona = nombreCompleto(mapas.escoltas[fila.escolta_id]);
                    const desde = formatearFecha(fila.fecha_inicio);
                    const hasta = formatearFecha(fila.fecha_fin || fila.fecha_inicio);
                    const mensaje = [
                      '*Constancia de permiso aprobado*',
                      `Personal: ${persona}`,
                      `Tipo: ${nombreTipo(mapas.tipos[fila.tipo_id])}`,
                      `Vigencia: ${desde === hasta ? desde : desde + ' al ' + hasta}`,
                      `Referencia: ${fila.id}`,
                    ].join('\n');
                    window.open(`https://wa.me/?text=${encodeURIComponent(mensaje)}`, '_blank', 'noopener,noreferrer');
                  }}>Compartir por WhatsApp</Button>
                )}
                {puedeRevisar && fila.estado === 'pendiente' && (
                  <>
                    <Button variant="success" size="sm" leftIcon={CheckCircle2} onClick={() => abrirRevision(fila, 'aprobado')}>Aprobar</Button>
                    <Button variant="danger" size="sm" leftIcon={XCircle} onClick={() => abrirRevision(fila, 'rechazado')}>Rechazar</Button>
                  </>
                )}
              </>
            )}
          />

          {!cargando && filtrados.some((permiso) => permiso.notas_revision) && (
            <div className="mt-5 space-y-2">
              <h3 className="text-sm font-bold text-slate-200">Notas de revisión recientes</h3>
              {filtrados.filter((permiso) => permiso.notas_revision).slice(0, 3).map((permiso) => (
                <div key={permiso.id} className="rounded-xl border border-slate-800 bg-[#0e1217] p-3 text-sm text-slate-300">
                  <strong className="text-slate-100">{nombreCompleto(mapas.escoltas[permiso.escolta_id])}:</strong> {permiso.notas_revision}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>}

      <Modal open={Boolean(permisoCalendario)} title={puedeRevisar ? 'Cambiar fechas del permiso' : 'Detalle del permiso'}
        onClose={() => { if (!guardando) setPermisoCalendario(null); }}
        footer={puedeRevisar && permisoCalendario && (
          <Button onClick={guardarFechas} loading={guardando}
            disabled={!permisoCalendario.inicio || Boolean(permisoCalendario.fin && permisoCalendario.fin < permisoCalendario.inicio)}>Guardar fechas</Button>
        )}>
        {permisoCalendario && (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-800 bg-[#0e1217] p-3 text-sm text-slate-200">
              <p className="font-semibold">{nombreTipo(mapas.tipos[permisoCalendario.permiso.tipo_id])} · {estadoLabel(permisoCalendario.permiso.estado)}</p>
              <p className="mt-1 text-xs text-slate-300">
                <strong className="text-slate-100">Motivo:</strong> {permisoCalendario.permiso.motivo || 'Sin motivo registrado'}
              </p>
              {permisoCalendario.permiso.notas_revision && (
                <p className="mt-1 text-xs text-slate-400">
                  <strong className="text-slate-300">Notas de revisión:</strong> {permisoCalendario.permiso.notas_revision}
                </p>
              )}
            </div>
            <Input label="Fecha de inicio" type="date" required value={permisoCalendario.inicio} disabled={guardando || !puedeRevisar}
              onChange={(e) => setPermisoCalendario((prev) => ({ ...prev, inicio: e.target.value }))} />
            <Input label="Fecha de fin" type="date" value={permisoCalendario.fin} min={permisoCalendario.inicio} disabled={guardando || !puedeRevisar}
              onChange={(e) => setPermisoCalendario((prev) => ({ ...prev, fin: e.target.value }))} />
          </div>
        )}
      </Modal>

      <Modal
        open={modalSolicitud}
        onClose={() => { if (!guardando) cerrarSolicitud(); }}
        onBack={solicitarPermiso.abierta ? solicitarPermiso.volver : undefined}
        backDisabled={guardando}
        title="Nueva solicitud de permiso"
        description="El supervisor revisará la solicitud."
        size="lg"
        footer={
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button onClick={guardarSolicitud} loading={guardando} fullWidth className="sm:w-auto">Enviar solicitud</Button>
            <Button variant="outline" onClick={cerrarSolicitud} disabled={guardando} fullWidth className="sm:w-auto">Cancelar</Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="¿Quién solicita el permiso?" required value={formulario.escolta_id} error={errores.escolta_id}
            onChange={(evento) => cambiar('escolta_id', evento.target.value)}
            disabled={role === 'escolta'}
            help={role === 'escolta' ? 'Se selecciona automáticamente tu ficha.' : undefined}
          >
            <option value="">Selecciona un escolta</option>
            {escoltas.map((escolta) => (
              <option key={escolta.id} value={escolta.id}>{nombreCompleto(escolta)}</option>
            ))}
          </Select>
          <Select
            label="¿Qué tipo de permiso necesitas?" required value={formulario.tipo_id} error={errores.tipo_id}
            onChange={(evento) => cambiar('tipo_id', evento.target.value)}
            help={tipos.length ? undefined : 'Aún no hay tipos de permiso configurados.'}
          >
            <option value="">Selecciona un tipo</option>
            {tipos.map((tipo) => (
              <option key={tipo.id} value={tipo.id}>{nombreTipo(tipo)}</option>
            ))}
          </Select>
          <Input
            label="¿Cuándo empieza?" type="date" alElegirFecha={(fecha) => cambiar('fecha_inicio', fecha)} required value={formulario.fecha_inicio} error={errores.fecha_inicio}
            onChange={(evento) => cambiar('fecha_inicio', evento.target.value)}
          />
          <div className="space-y-2">
            <Input
              label="¿Cuándo termina?" type="date" min={formulario.fecha_inicio || undefined}
              value={formulario.fecha_fin} error={errores.fecha_fin}
              onChange={(evento) => cambiar('fecha_fin', evento.target.value)}
            />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Duración del permiso">
              {[[7, '1 semana'], [15, '15 días'], ['mes', '1 mes']].map(([duracion, texto]) => {
                const fin = formulario.fecha_inicio ? finPermiso(formulario.fecha_inicio, duracion) : '';
                return (
                  <Button key={duracion} type="button" size="sm" variant={fin && formulario.fecha_fin === fin ? 'primary' : 'outline'}
                    className="!rounded-full" disabled={!fin || guardando}
                    aria-pressed={Boolean(fin && formulario.fecha_fin === fin)}
                    onClick={() => cambiar('fecha_fin', fin)}>{texto}</Button>
                );
              })}
            </div>
            <p className="text-xs text-slate-400">El día de inicio cuenta. Deja el fin vacío para un solo día.</p>
          </div>
          <Textarea
            label="¿Por qué necesitas el permiso?" required value={formulario.motivo} error={errores.motivo} containerClassName="sm:col-span-2"
            onChange={(evento) => cambiar('motivo', evento.target.value)}
            placeholder="Explica por qué necesitas el permiso…"
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(revision)}
        onClose={() => setRevision(null)}
        title={revision?.estado === 'aprobado' ? 'Aprobar permiso' : 'Rechazar permiso'}
        description={revision ? `${nombreCompleto(mapas.escoltas[revision.permiso.escolta_id])} · ${nombreTipo(mapas.tipos[revision.permiso.tipo_id])}` : ''}
        size="sm"
        footer={
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button
              variant={revision?.estado === 'aprobado' ? 'success' : 'danger'}
              onClick={confirmarRevision}
              loading={guardando}
              fullWidth
              className="sm:w-auto"
            >
              Confirmar {revision?.estado === 'aprobado' ? 'aprobación' : 'rechazo'}
            </Button>
            <Button variant="outline" onClick={() => setRevision(null)} disabled={guardando} fullWidth className="sm:w-auto">Cancelar</Button>
          </div>
        }
      >
        {revision && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-[#0e1217] p-3 text-sm text-slate-300">
              <p><strong>Periodo:</strong> {formatearFecha(revision.permiso.fecha_inicio)} {revision.permiso.fecha_fin ? `→ ${formatearFecha(revision.permiso.fecha_fin)}` : ''}</p>
              <p className="mt-1"><strong>Motivo:</strong> {revision.permiso.motivo}</p>
            </div>
            <Textarea
              label="Notas de revisión"
              value={notasRevision}
              onChange={(evento) => setNotasRevision(evento.target.value)}
              placeholder={revision.estado === 'rechazado' ? 'Indica el motivo del rechazo…' : 'Observaciones para el escolta (opcional)'}
              help={revision.estado === 'rechazado' ? 'Obligatorio para que el escolta entienda la decisión.' : 'Se guardarán junto con tu decisión.'}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

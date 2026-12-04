import { useAccionRapida } from '../hooks/useAccionRapida.js';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import {
  CalendarClock,
  CheckCircle2,
  Copy,
  FileCheck2,
  FileText,
  FileSpreadsheet,
  Filter,
  MessageCircle,
  Plus,
  Search,
  XCircle,
} from 'lucide-react';
import CalendarioDescansos from '../components/CalendarioDescansos.jsx';
import CalendarioDescansosTelefono from '../components/CalendarioDescansosTelefono.jsx';
import { FORMATOS_SOPORTE_PERMISO, tipoPermisoVigente } from '../lib/tiposPermiso.js';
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
import { categoriaEquipo, crear, formatearFecha, formatearFechaHora, hoyISO, listar, nombreCompleto, TABLAS } from '../lib/data.js';
import { fechaRotacion } from '../lib/rotacion.js';
import { estadoLabel, estadoTone, OPCIONES_ESTADO_PERMISO } from '../lib/constants.js';

import { detallePermisoWhatsApp } from '../lib/reporteWhatsApp.js';
import VistaPreviaPdf from '../components/VistaPreviaPdf.jsx';
import SoportesPermiso from '../components/SoportesPermiso.jsx';
import VistaPreviaExcel from '../reportes/VistaPreviaExcel.tsx';
import { exportarPDF, esErrorCargaReporte } from '../reportes/exportarModulo.ts';
import { moldearReporte, preferenciasSeguras } from '../reportes/reporteModuloMoldeable.ts';
import { ambitoPermisos, diasPermiso, folioPermiso, PERMISO_RELACIONES } from '../reportes/fuentesReportes.js';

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

export default function Permisos({ rotacion, mostrarSolicitudes, onPendientes, grupoId = "todos", grupos = [], onGrupo, filtrosCalendario, onFiltrosCalendario, lite = false }) {
  const { role, user } = useAuth();
  const toast = useToast();
  const puedeRevisar = ['admin', 'supervisor'].includes(role);
  const puedeSolicitar = ['admin', 'supervisor', 'escolta'].includes(role);

  const [permisos, setPermisos] = useState([]);
  const [tipos, setTipos] = useState([]);
  const [escoltas, setEscoltas] = useState([]);
  const [errorPersonal, setErrorPersonal] = useState('');
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [permisoCalendario, setPermisoCalendario] = useState(null);
  const [pdfPermiso, setPdfPermiso] = useState(null);
  const [excelPermiso, setExcelPermiso] = useState(null);
  const [exportando, setExportando] = useState('');
  const [errorCarga, setErrorCarga] = useState(false);
  const [mensajePermiso, setMensajePermiso] = useState(null);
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
        listar(TABLAS.permisos, { select: `*,${PERMISO_RELACIONES}`, ordenarPor: 'fecha_inicio', ascendente: false }),
        listar(TABLAS.tiposPermiso, { ordenarPor: 'nombre', ascendente: true }),
        listar(TABLAS.escoltas, { ordenarPor: 'nombres', ascendente: true }),
      ]);

      const escoltasCargadas = resultados[2].status === 'fulfilled'
        ? resultados[2].value.filter((item) => !item.notas?.includes('[PAPELERA:true]')) : [];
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
        setErrorPersonal('');
      } else {
        setErrorPersonal(resultados[2].reason?.message || 'No se pudo cargar la lista.');
      }
    } finally {
      setCargando(false);
    }
  }, [role, user?.id, toast]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    onPendientes?.(permisos.filter((permiso) => permiso.estado === 'pendiente').length);
  }, [onPendientes, permisos]);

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
      return coincideTexto && coincideEstado && (grupoId === 'todos' || (escolta && categoriaEquipo(escolta) === grupoId));
    });
  }, [permisos, mapas, busqueda, filtroEstado, grupoId]);

  const abrirSolicitud = ({ escoltaId, fecha } = {}) => {
    const propio = escoltas.find((escolta) => escolta.user_id === user?.id);
    if (role === 'escolta' && !propio) {
      if (solicitarPermiso.abierta) solicitarPermiso.cerrar();
      toast.warning('No encontramos tu ficha de escolta', 'Pide al administrador que relacione tu usuario con tu ficha.');
      return;
    }
    setSoportes([]);
    setSolicitudConSoportes(null);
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
  const cerrarDetalle = () => {
    setPermisoCalendario(null);
    setMensajePermiso(null);
    setErrorCarga(false);
  };

  const abrirDetalle = (permiso) => {
    setMensajePermiso(null);
    setPermisoCalendario({ permiso, inicio: permiso.fecha_inicio, fin: permiso.fecha_fin || '' });
  };

  const mensajeWhatsApp = (permiso) => {
    const personal = mapas.escoltas[permiso.escolta_id];
    const detalle = detallePermisoWhatsApp({
      personal: personal ? nombreCompleto(personal) : null,
      codigo: personal?.codigo,
      grupo: personal ? grupos.find((equipo) => equipo.id === categoriaEquipo(personal))?.label : null,
      tipo: nombreTipo(mapas.tipos[permiso.tipo_id]),
      estado: estadoLabel(permiso.estado),
      inicio: permiso.fecha_inicio,
      fin: permiso.fecha_fin,
      dias: diasPermiso(permiso),
      referencia: folioPermiso(permiso.folio),
    });
    const titulo = permiso.estado === 'aprobado' ? 'Constancia de permiso aprobado' : 'Detalle de solicitud de permiso';
    if (permiso.aprobado_at) detalle.push(`🕒 *Revisión:* ${formatearFechaHora(permiso.aprobado_at)}`);
    return [`📋 *${titulo}*`, '', ...detalle].join('\n');
  };

  const seleccionarDia = (escoltaId, fecha) => {
    const existente = permisos.find((permiso) => permiso.escolta_id === escoltaId
      && ['pendiente', 'aprobado'].includes(permiso.estado)
      && permiso.fecha_inicio <= fecha && (permiso.fecha_fin || permiso.fecha_inicio) >= fecha);
    if (proximosDescansos.abierta) proximosDescansos.cerrar();
    if (existente) abrirDetalle(existente);
    else if (puedeSolicitar) abrirSolicitud({ escoltaId, fecha });
  };
  const moverPermiso = (id, escoltaId, fecha) => {
    const permiso = permisos.find((fila) => String(fila.id) === id && fila.escolta_id === escoltaId
      && ['pendiente', 'aprobado'].includes(fila.estado));
    if (!puedeRevisar || !permiso || permiso.fecha_inicio === fecha) return;
    const duracion = permiso.fecha_fin ? (Date.parse(permiso.fecha_fin) - Date.parse(permiso.fecha_inicio)) / 86_400_000 : 0;
    if (proximosDescansos.abierta) proximosDescansos.cerrar();
    setMensajePermiso(null);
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
      cerrarDetalle();
      await cargar();
      toast.success('Fechas actualizadas');
    } catch (error) {
      toast.error('No se pudieron cambiar las fechas', error.message);
    } finally {
      setGuardando(false);
    }
  };
  const calendario = lite
    ? <CalendarioDescansosTelefono escoltas={escoltas} permisos={permisos} tipos={tipos} rotacion={rotacion}
      errorPersonal={errorPersonal} cargandoPersonal={cargando && !escoltas.length}
      grupoId={grupoId} grupos={grupos} onGrupo={onGrupo} usuarioId={user?.id} puedeSolicitar={puedeSolicitar}
      puedeVerCupo={puedeRevisar} alGuardar={cargar}
      mes={filtrosCalendario.mes} onMes={(mes) => onFiltrosCalendario((filtros) => ({ ...filtros, mes }))}
      alVerPermiso={(permiso) => {
        if (proximosDescansos.abierta) proximosDescansos.cerrar();
        abrirDetalle(permiso);
      }} />
    : (!cargando || escoltas.length > 0) && <CalendarioDescansos escoltas={escoltas} permisos={permisos} tiposPermiso={mapas.tipos} grupoId={grupoId} grupos={grupos} onGrupo={onGrupo} rotacion={rotacion}
      alElegir={seleccionarDia} soloConsultar={!puedeSolicitar} filtrosCalendario={filtrosCalendario} onFiltrosCalendario={onFiltrosCalendario} alMover={puedeRevisar ? moverPermiso : undefined} />;

  const [soportes, setSoportes] = useState([]);
  const [solicitudConSoportes, setSolicitudConSoportes] = useState(null);
  const cambiar = (campo, valor) => {
    setFormulario((actual) => ({ ...actual, [campo]: valor }));
    setErrores((actual) => ({ ...actual, [campo]: undefined }));
  };

  const agregarSoportes = (archivos) => {
    const lote = [...soportes, ...archivos];
    const pdfs = lote.filter(({ type }) => type === 'application/pdf').length;
    if (lote.some(({ type, size }) => !FORMATOS_SOPORTE_PERMISO.includes(type) || !size || size > 5 * 1024 * 1024)
        || pdfs > 2 || lote.length - pdfs > 4) {
      toast.warning('Adjunta hasta 4 fotos JPG, PNG o WebP y 2 PDF de hasta 5 MB por archivo.');
      return;
    }
    setSoportes(lote);
  };

  const guardarSolicitud = async () => {
    if (guardando) return;
    const nuevosErrores = {};
    if (!formulario.escolta_id) nuevosErrores.escolta_id = 'Selecciona el escolta solicitante.';
    if (!solicitudConSoportes && !tipoPermisoVigente(mapas.tipos[formulario.tipo_id])) nuevosErrores.tipo_id = 'Selecciona un tipo de permiso vigente.';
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
      const permiso = solicitudConSoportes || await crear(TABLAS.permisos, valores);
      if (soportes.length) {
        setSolicitudConSoportes(permiso);
        for (const archivo of soportes) {
          await apiFetch(`/permisos/${permiso.id}/soportes`, { method: 'POST', body: archivo });
          setSoportes((pendientes) => pendientes.slice(1));
        }
      }
      toast.success('Solicitud enviada', 'Quedó pendiente de revisión por supervisor o administración.');
      cerrarSolicitud();
      await cargar();
    } catch (error) {
      toast.error('No se pudo completar el envío', error.message);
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

  const permisoAbierto = permisoCalendario?.permiso;
  const permisoVigente = permisos.find((permiso) => permiso.id === permisoAbierto?.id) ?? permisoAbierto;
  const personalPermiso = mapas.escoltas[permisoVigente?.escolta_id];
  const tipoPermiso = mapas.tipos[permisoVigente?.tipo_id];
  const editable = puedeRevisar && ['pendiente', 'aprobado'].includes(permisoVigente?.estado);
  const fechaModificada = permisoCalendario && (permisoCalendario.inicio !== permisoAbierto.fecha_inicio
    || (permisoCalendario.fin || permisoCalendario.inicio) !== (permisoAbierto.fecha_fin || permisoAbierto.fecha_inicio));
  const hoy = hoyISO();
  const vigencia = permisoVigente?.estado === 'aprobado' && (
    hoy < permisoVigente.fecha_inicio ? 'Programado'
    : hoy > (permisoVigente.fecha_fin || permisoVigente.fecha_inicio) ? 'Finalizado' : 'Vigente'
  );
  const exportarPermiso = async (formato) => {
    if (!permisoVigente || exportando) return;
    const nombre = personalPermiso ? nombreCompleto(personalPermiso) : 'personal';
    const codigo = String(personalPermiso?.codigo || 'personal').replace(/[^a-z0-9-]/gi, '-');
    const archivo = `permiso-${codigo}-${permisoVigente.fecha_inicio}.${formato}`;
    const ambito = ambitoPermisos([{ ...permisoVigente, escoltas: personalPermiso, tipos_permiso: tipoPermiso }], undefined, grupos);
    const preferencias = preferenciasSeguras(ambito, { presentacion: 'fichas' });
    const modelo = moldearReporte(ambito, { desde: '', hasta: '', valores: {} }, preferencias);
    const titulo = `Permiso · ${nombre}`;
    setExportando(formato);
    setErrorCarga(false);
    try {
      if (formato === 'pdf') {
        const firma = permisoVigente.estado === 'aprobado'
          ? await apiFetch('/permisos/' + permisoVigente.id + '/firma') : null;
        const firmante = firma?.aprobador_nombre || permisoVigente.revisor?.full_name;
        const coincideFirma = firma && firma.fecha_inicio === permisoVigente.fecha_inicio
          && firma.fecha_fin === permisoVigente.fecha_fin && firma.aprobador_id === permisoVigente.aprobado_por;
        const firmas = [
          { texto: personalPermiso ? nombre : permisoVigente.solicitante?.full_name || 'Nombre sin registrar', cargo: 'Solicitante' },
          { texto: permisoVigente.estado === 'aprobado' ? firmante || 'Nombre sin registrar'
            : permisoVigente.estado === 'pendiente' ? 'Pendiente de aprobación' : 'Sin aprobación',
            cargo: 'Aprobado por', imagen: coincideFirma ? firma.imagen : undefined },
        ];
        setPdfPermiso({ pdf: await exportarPDF(titulo, modelo, preferencias, { firmas, mostrarAlcance: false }), archivo });
      } else {
        setExcelPermiso({ titulo, modelo, archivo });
      }
    } catch (error) {
      if (esErrorCargaReporte(error)) setErrorCarga(true);
      else toast.error('No se pudo generar el reporte', error.message);
    } finally {
      setExportando('');
    }
  };
  const datosPermiso = permisoVigente ? [
    ['Inicio', formatearFecha(permisoVigente.fecha_inicio)],
    ['Fin', formatearFecha(permisoVigente.fecha_fin || permisoVigente.fecha_inicio)],
    ['Duración', diasPermiso(permisoVigente) ?? '—'],
    ['Registrado', formatearFechaHora(permisoVigente.created_at)],
    ['Solicitante', permisoVigente.solicitante?.full_name || '—'],
    ['Revisado', formatearFechaHora(permisoVigente.aprobado_at)],
    ['Aprobado por', permisoVigente.estado === 'aprobado' ? permisoVigente.revisor?.full_name || '—' : '—'],
    ['Folio', folioPermiso(permisoVigente.folio) || '—'],
    ['Última actualización', formatearFechaHora(permisoVigente.updated_at)],
  ] : [];

  const pendientes = filtrados.filter((permiso) => permiso.estado === 'pendiente').length;


  return (
    <div className="space-y-6">
      {proximosDescansos.abierta ? (
        <Modal open title="Próximos descansos" size="xl"
          onClose={proximosDescansos.cerrar} onBack={proximosDescansos.volver}>
          {calendario || <p role="status">Cargando calendario…</p>}
        </Modal>
      ) : !mostrarSolicitudes && (
        <>
          {lite && puedeSolicitar && <Button leftIcon={Plus} disabled={cargando} onClick={abrirSolicitud}>
            Solicitar permiso
          </Button>}
          {calendario}
        </>
      )}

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
                <Button variant="outline" size="sm" leftIcon={FileText} onClick={() => abrirDetalle(fila)}>Ver detalle</Button>
                {fila.estado === 'aprobado' && (
                  <Button variant="outline" size="sm" leftIcon={MessageCircle} onClick={() => {
                    abrirDetalle(fila);
                    setMensajePermiso(mensajeWhatsApp(fila));
                  }}>WhatsApp</Button>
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

      <Modal open={Boolean(permisoVigente) && !pdfPermiso && !excelPermiso} title="Detalle del permiso" size="lg"
        onClose={() => { if (!guardando && !exportando) cerrarDetalle(); }}
        footer={editable && (
          <Button onClick={guardarFechas} loading={guardando}
            disabled={!fechaModificada || !permisoCalendario.inicio || Boolean(permisoCalendario.fin && permisoCalendario.fin < permisoCalendario.inicio)}>
            Guardar fechas
          </Button>
        )}>
        {permisoVigente && (
          <div className="space-y-4">
            <section className="space-y-4 rounded-2xl border border-slate-700 bg-slate-900/50 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="mt-1 text-lg font-bold">{nombreCompleto(personalPermiso)}</p>
                  <p className="text-sm text-slate-400">{[nombreTipo(tipoPermiso), personalPermiso?.codigo].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={estadoTone(permisoVigente.estado)}>{estadoLabel(permisoVigente.estado)}</Badge>
                  {vigencia && <Badge>{vigencia}</Badge>}
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-700 pt-4 text-sm sm:grid-cols-3">
                {datosPermiso.map(([campo, valor]) => (
                  <div key={campo} className="min-w-0">
                    <dt className="text-xs text-slate-400">{campo}</dt>
                    <dd className="mt-0.5 break-words font-semibold">{campo === 'Duración' && typeof valor === 'number'
                      ? `${valor} ${valor === 1 ? 'día calendario' : 'días calendario'}` : valor}</dd>
                  </div>
                ))}
              </dl>
              <dl className="grid gap-3 border-t border-slate-700 pt-4 text-sm sm:grid-cols-2">
                <div className="min-w-0"><dt className="text-xs text-slate-400">Motivo</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words">{permisoVigente.motivo || '—'}</dd></div>
                <div className="min-w-0"><dt className="text-xs text-slate-400">Notas de revisión</dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words">{permisoVigente.notas_revision || '—'}</dd></div>
              </dl>
              {puedeSolicitar &&
                <SoportesPermiso key={permisoVigente.id} permisoId={permisoVigente.id} adjuntar={tipoPermisoVigente(tipoPermiso)} />}
              <div className="grid gap-2 sm:grid-cols-3">
                <Button variant="outline" leftIcon={FileText} loading={exportando === 'pdf'}
                  disabled={guardando || Boolean(exportando)} onClick={() => exportarPermiso('pdf')}>PDF</Button>
                <Button variant="outline" leftIcon={FileSpreadsheet} loading={exportando === 'xlsx'}
                  disabled={guardando || Boolean(exportando)} onClick={() => exportarPermiso('xlsx')}>Excel</Button>
                <Button variant="outline" leftIcon={MessageCircle} aria-expanded={mensajePermiso !== null}
                  className="border-emerald-700 text-emerald-300" onClick={() => setMensajePermiso((actual) =>
                    actual === null ? mensajeWhatsApp(permisoVigente) : null)}>WhatsApp</Button>
              </div>
              {errorCarga && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <p>Actualiza la página para cargar el exportador y vuelve a abrir el permiso.</p>
                  <Button size="sm" variant="outline" onClick={() => window.location.reload()}>Actualizar página</Button>
                </div>
              )}
              {mensajePermiso !== null && (
                <div className="space-y-2">
                  <Textarea label="Mensaje para WhatsApp" rows={7} value={mensajePermiso} onChange={(e) => setMensajePermiso(e.target.value)} />
                  <Button size="sm" variant="success" leftIcon={Copy} disabled={!mensajePermiso.trim()}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(mensajePermiso.trim());
                        toast.success('Mensaje copiado');
                      } catch {
                        toast.error('No se pudo copiar el mensaje');
                      }
                    }}>
                    Copiar mensaje
                  </Button>
                </div>
              )}
            </section>
            {editable && (
              <fieldset className="grid gap-3 rounded-xl border border-slate-700 px-4 pb-4 pt-2 sm:grid-cols-2">
                <legend className="px-1 text-sm font-semibold">Cambiar fechas</legend>
                <Input label="Fecha de inicio" type="date" required value={permisoCalendario.inicio} disabled={guardando}
                  onChange={(e) => setPermisoCalendario((prev) => ({ ...prev, inicio: e.target.value }))} />
                <Input label="Fecha de fin" type="date" value={permisoCalendario.fin} min={permisoCalendario.inicio} disabled={guardando}
                  onChange={(e) => setPermisoCalendario((prev) => ({ ...prev, fin: e.target.value }))} />
              </fieldset>
            )}
          </div>
        )}
      </Modal>
      {pdfPermiso && <VistaPreviaPdf documento={pdfPermiso} onClose={() => setPdfPermiso(null)} />}
      {excelPermiso && <VistaPreviaExcel documento={excelPermiso} onClose={() => setExcelPermiso(null)} />}

      <Modal
        open={modalSolicitud}
        onClose={() => { if (!guardando) cerrarSolicitud(); }}
        onBack={solicitarPermiso.abierta ? solicitarPermiso.volver : undefined}
        backDisabled={guardando}
        title={solicitudConSoportes ? 'Completar soportes de la solicitud' : 'Nueva solicitud de permiso'}
        description={solicitudConSoportes ? 'La solicitud ya está registrada. Puedes reintentar los soportes pendientes.' : 'El supervisor revisará la solicitud.'}
        size="lg"
        footer={
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button onClick={guardarSolicitud} loading={guardando} fullWidth className="sm:w-auto">{solicitudConSoportes ? 'Enviar soportes pendientes' : 'Enviar solicitud'}</Button>
            <Button variant="outline" onClick={cerrarSolicitud} disabled={guardando} fullWidth className="sm:w-auto">{solicitudConSoportes ? 'Cerrar' : 'Cancelar'}</Button>
          </div>
        }
      >
        <fieldset disabled={guardando || Boolean(solicitudConSoportes)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
            onChange={(evento) => {
              cambiar('tipo_id', evento.target.value);
            }}
            help={tipos.length ? undefined : 'Aún no hay tipos de permiso configurados.'}
          >
            <option value="">Selecciona un tipo</option>
            {tipos.filter(tipoPermisoVigente).map((tipo) => (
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
        </fieldset>
        {(solicitudConSoportes || tipoPermisoVigente(mapas.tipos[formulario.tipo_id])) && (
          <section className="mt-4 space-y-2 rounded-xl border border-slate-700 p-3">
            <Input label="Adjuntar soportes (opcional)" type="file" multiple accept={FORMATOS_SOPORTE_PERMISO.join(',')}
              disabled={guardando || Boolean(solicitudConSoportes)} help="Hasta 4 fotos y 2 PDF, de 5 MB como máximo por archivo."
              onChange={(evento) => {
                agregarSoportes(Array.from(evento.currentTarget.files));
                evento.currentTarget.value = '';
              }} />
            {soportes.map((archivo, i) => (
              <div key={i} className="flex items-center justify-between gap-2 text-sm">
                <span className="break-all">{archivo.name}</span>
                <Button size="sm" variant="ghost" disabled={guardando}
                  onClick={() => setSoportes((actual) => actual.filter((_, posicion) => posicion !== i))}>Quitar</Button>
              </div>
            ))}
          </section>
        )}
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

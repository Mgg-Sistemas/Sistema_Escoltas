import FotoConCarga from '../components/FotoConCarga.jsx';
import { catalogoEquipos } from '../lib/equipos.js';
import ImportarNominaModal from '../components/ImportarNominaModal.jsx';
import { categoriaEquipo } from '../lib/data.js';
import { reporteNomina } from '../reportes/fuentesReportes.js';
import { CLAVE_ROTACION, diasSinDescanso, fechaRotacion, leerRotacion } from '../lib/rotacion.js';
import { supabase } from '../lib/supabase.js';
import { api, apiFetch } from '../lib/api.js';
import DatosPagoNomina, { tieneDatosPagoNomina } from '../components/DatosPagoNomina.jsx';
import VistaPreviaPdf from "../components/VistaPreviaPdf.jsx";
import BotonRestablecerModulo from "../components/BotonRestablecerModulo.jsx";
import ReporteModulo from "../components/ReporteModulo.jsx";
import { useAccionRapida } from '../hooks/useAccionRapida.js';
import { useOutletContext } from 'react-router-dom';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import {
  Banknote,
  Calculator,
  CheckSquare,
  Copy,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  History,
  LockKeyhole,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Square,
  UserCheck,
  UsersRound,
  WalletCards,
  X,
} from 'lucide-react';
import {
  codificarMetaPago,
  decodificarMetaPago,
  fmtBsPago,
  fmtUsdPago,
  METODOS_PAGO_COMPLETOS,
  MONEDAS_PAGO,
} from '../lib/pagoMeta.js';
import { mensajeHistorialPagosWhatsApp, normalizarTelefonoWhatsApp } from '../lib/whatsappPagos.js';
import DataTable from '../components/DataTable.jsx';
import SelectorPeriodoNomina from '../components/SelectorPeriodoNomina.jsx';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  HelpTip,
  Input,
  Modal,
  Select,
  StatCard,
  useToast,
} from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import {
  actualizar,
  areaOperativa,
  crear,
  crearVarios,
  formatearFecha,
  formatearMoneda,
  formatearNumero,
  hoyISO,
  listar,
  nombreCompleto,
  totalNomina,
  TABLAS,
} from '../lib/data.js';
import {
  estadoLabel,
  estadoTone,
  METODOS_PAGO,
  OPCIONES_ESTADO_PAGO,
} from '../lib/constants.js';

async function cargarAusenciasNomina() {
  const [ajuste] = await listar('ajustes_sistema', { select: 'valor', filtros: { clave: CLAVE_ROTACION } });
  const permisos = [];
  const tamano = 500;
  for (let inicio = 0; ; inicio += tamano) {
    const { data, error } = await supabase.from(TABLAS.permisos)
      .select('escolta_id,estado,fecha_inicio,fecha_fin')
      .eq('estado', 'aprobado').order('id').range(inicio, inicio + tamano - 1);
    if (error) throw error;
    permisos.push(...data);
    if (data.length < tamano) break;
  }
  return { permisos, rotacion: leerRotacion(ajuste?.valor).activa };
}

function FotoNomina({ persona }) {
  const iniciales = persona ? nombreCompleto(persona).split(/\s+/).slice(0, 2).map((parte) => parte[0]).join('') : '—';
  return <FotoConCarga referencia={persona?.foto_url} claseImagen="object-cover"
    className="h-10 w-10 rounded-xl border border-slate-700 bg-slate-800 text-brand-300"
    alternativa={<span aria-hidden="true" className="text-xs font-bold">{iniciales}</span>} />;
}

const MESES = [
  'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'
];

export function generarNombrePeriodo(fechaInicio, fechaFin) {
  if (!fechaInicio || !fechaFin) return '';
  const [, mI, dI] = fechaInicio.split('-').map(Number);
  const [, , dF] = fechaFin.split('-').map(Number);
  if (!mI) return '';
  const mesNombre = MESES[mI - 1] || 'MES';
  const mitad = (dI <= 5 && dF <= 15) ? 'PRIMERA MITAD' : 'SEGUNDA MITAD';
  const diaI = String(dI).padStart(2, '0');
  const diaF = String(dF).padStart(2, '0');
  return `${mitad} DEL MES DE ${mesNombre} DEL ${diaI} AL ${diaF}`;
}

export function sugerirPeriodoQuincenal(periodosExistentes = []) {
  const ordenados = [...periodosExistentes]
    .filter((p) => p.fecha_fin)
    .sort((a, b) => b.fecha_fin.localeCompare(a.fecha_fin));
  const ultimo = ordenados[0];

  let anio, mes, quincena;

  if (ultimo) {
    const [uAnio, uMes, uDia] = ultimo.fecha_fin.split('-').map(Number);
    if (uDia <= 15) {
      anio = uAnio;
      mes = uMes;
      quincena = 2;
    } else {
      if (uMes === 12) {
        anio = uAnio + 1;
        mes = 1;
      } else {
        anio = uAnio;
        mes = uMes + 1;
      }
      quincena = 1;
    }
  } else {
    const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' }).format(new Date());
    const [hAnio, hMes, hDia] = hoy.split('-').map(Number);
    anio = hAnio;
    mes = hMes;
    quincena = hDia <= 15 ? 1 : 2;
  }

  const mesStr = String(mes).padStart(2, '0');
  const mesNombre = MESES[mes - 1];
  const ultimoDia = new Date(anio, mes, 0).getDate();

  if (quincena === 1) {
    const fecha_inicio = `${anio}-${mesStr}-01`;
    const fecha_fin = `${anio}-${mesStr}-15`;
    const nombre = `PRIMERA MITAD DEL MES DE ${mesNombre} DEL 01 AL 15`;
    return { nombre, fecha_inicio, fecha_fin };
  } else {
    const fecha_inicio = `${anio}-${mesStr}-16`;
    const fecha_fin = `${anio}-${mesStr}-${ultimoDia}`;
    const nombre = `SEGUNDA MITAD DEL MES DE ${mesNombre} DEL 16 AL ${ultimoDia}`;
    return { nombre, fecha_inicio, fecha_fin };
  }
}

const FRECUENCIAS = [
  { value: 'quincenal', label: 'Quincenal (1–15 / 16–fin de mes)' },
  { value: 'semanal', label: 'Semanal (lunes a domingo)' },
  { value: 'mensual', label: 'Mensual' },
  { value: 'trimestral', label: 'Trimestral (calendario)' },
  { value: 'personalizado', label: 'Personalizado' },
];

function sugerirCorte(frecuencia, referencia) {
  const fecha = new Date(referencia + 'T00:00:00Z');
  const fechaInicio = new Date(fecha);
  const fechaFin = new Date(fecha);
  if (frecuencia === 'semanal') {
    fechaInicio.setUTCDate(fecha.getUTCDate() - (fecha.getUTCDay() + 6) % 7);
    fechaFin.setTime(fechaInicio.getTime());
    fechaFin.setUTCDate(fechaInicio.getUTCDate() + 6);
  } else {
    const mes = fecha.getUTCMonth();
    const inicioMes = frecuencia === 'trimestral' ? mes - mes % 3 : mes;
    fechaInicio.setUTCMonth(inicioMes, 1);
    fechaFin.setUTCMonth(inicioMes + (frecuencia === 'trimestral' ? 3 : 1), 0);
  }
  const fecha_inicio = fechaInicio.toISOString().slice(0, 10);
  const fecha_fin = fechaFin.toISOString().slice(0, 10);
  return { fecha_inicio, fecha_fin, nombre: generarNombrePeriodo(fecha_inicio, fecha_fin) };
}

const FORM_PERIODO = { nombre: '', fecha_inicio: '', fecha_fin: '' };
const MARCA_BONO_PERMANENTE = /^\[BONO_PERMANENTE:(\d+(?:\.\d{1,2})?)\][ \t]*/;

function leerBonoPermanente(detalle) {
  const monto = Number(detalle?.notas?.match(MARCA_BONO_PERMANENTE)?.[1]) || 0;
  return Math.min(monto, Math.max(0, Number(detalle?.bonos) || 0));
}

function sumarBonos(formulario) {
  return Math.round(((Number(formulario.bonos) || 0) + (Number(formulario.bono_permanente) || 0)) * 100) / 100;
}

function leerSueldoBase(valor = '') {
  const texto = valor.trim();
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(texto)) return null;
  const monto = Number(texto.replace(',', '.'));
  return monto > 0 && monto <= 1_000_000_000 ? monto : null;
}

const FORM_DETALLE = {
  escolta_id: '', sueldo_base: '', bonos: '', bono_permanente: '', descuentos: '',
  horas_extras: '', dias_trabajados: '',
};
const FORM_PAGO = {
  periodo_id: '', escolta_id: '', monto: '', monto_bs: '', tasa: '', moneda: 'USD',
  fecha_pago: hoyISO(), metodo: 'transferencia', referencia: '', estado: 'confirmado',
};

export default function Nomina({ pestanaActiva }) {
  const cargarReporte = useMemo(() => reporteNomina(pestanaActiva === 'recibos'), [pestanaActiva]);
  const telefono = useOutletContext()?.telefono === true;
  const { role } = useAuth();
  const toast = useToast();
  const puedeEditar = ['admin', 'contador'].includes(role);
  const pagarNomina = useAccionRapida('pagar-nomina', puedeEditar && pestanaActiva === 'nomina');
  const [periodoPagoId, setPeriodoPagoId] = useState('');


  // Estados de Nómina
  const [periodos, setPeriodos] = useState([]);
  const [detalles, setDetalles] = useState([]);
  const [escoltas, setEscoltas] = useState([]);
  const [periodoId, setPeriodoId] = useState('');
  const [cargando, setCargando] = useState(true);

  // Modales Nómina
  const [modalPeriodo, setModalPeriodo] = useState(false);
  const [modalDetalle, setModalDetalle] = useState(false);
  const [modalMasivo, setModalMasivo] = useState(false);
  const [periodoPendiente, setPeriodoPendiente] = useState(null);
  const [importacion, setImportacion] = useState(null);
  const [busquedaMasiva, setBusquedaMasiva] = useState('');
  const [seleccionadosMasivos, setSeleccionadosMasivos] = useState(new Set());
  const [sueldosMasivos, setSueldosMasivos] = useState({});
  const [sueldoComun, setSueldoComun] = useState('');
  const pendientesSueldo = [...seleccionadosMasivos].filter((id) => leerSueldoBase(sueldosMasivos[id]) === null);
  const faltanSueldos = pendientesSueldo.length;
  const [editandoDetalle, setEditandoDetalle] = useState(null);
  const [frecuenciaPeriodo, setFrecuenciaPeriodo] = useState('quincenal');
  const [formPeriodo, setFormPeriodo] = useState(FORM_PERIODO);
  const [formDetalle, setFormDetalle] = useState(FORM_DETALLE);
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [abonosAConfirmar, setAbonosAConfirmar] = useState(null);
  const [confirmarCierre, setConfirmarCierre] = useState(false);

  // Modales Pagos
  const [consultaLote, setConsultaLote] = useState(false);
  const [lotePago, setLotePago] = useState(null);
  const [modalPago, setModalPago] = useState(false);
  const [formPago, setFormPago] = useState(FORM_PAGO);

  // Modal Recibo
  const [reciboSeleccionado, setReciboSeleccionado] = useState(null);
  const [documentoPdf, setDocumentoPdf] = useState(null);
  const [preparandoPdf, setPreparandoPdf] = useState(false);
  const [mostrarDesgloseMobile, setMostrarDesgloseMobile] = useState(false);

  const [equiposGuardados, setEquiposGuardados] = useState([]);
  const [equipoId, setEquipoId] = useState('todos');

  const [pagosRegistrados, setPagosRegistrados] = useState([]);
  const [errorPagos, setErrorPagos] = useState('');
  const [tasaBcv, setTasaBcv] = useState(0);
  const [filtroHistEscolta, setFiltroHistEscolta] = useState('');
  const [filtroHistMoneda, setFiltroHistMoneda] = useState('todas');
  const [filtroHistEstado, setFiltroHistEstado] = useState('todos');
  const [filtroHistDesde, setFiltroHistDesde] = useState('');
  const [filtroHistHasta, setFiltroHistHasta] = useState('');
  const [mensajeWs, setMensajeWs] = useState(null);

  const [ausencias, setAusencias] = useState(null);

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    try {
      const resultados = await Promise.allSettled([
        listar(TABLAS.periodosNomina, { ordenarPor: 'fecha_inicio', ascendente: false }),
        listar(TABLAS.detallesNomina),
        listar(TABLAS.escoltas, { ordenarPor: 'nombres', ascendente: true }),
        apiFetch('/escoltas/categorias'),
        listar(TABLAS.pagos, { select: 'id,periodo_id,escolta_id,monto,fecha_pago,metodo,referencia,comprobante_url,estado,created_at', ordenarPor: 'fecha_pago', ascendente: false }),
        api.obtenerTasas().catch(() => null),
        cargarAusenciasNomina(),
      ]);

      if (resultados[0].status === 'fulfilled') {
        setPeriodos(resultados[0].value);
        setPeriodoId((actual) => actual || resultados[0].value[0]?.id || '');
      }
      if (resultados[1].status === 'fulfilled') setDetalles(resultados[1].value);
      if (resultados[2].status === 'fulfilled') setEscoltas(resultados[2].value);
      if (resultados[3].status === 'fulfilled') setEquiposGuardados(resultados[3].value);
      if (resultados[4].status === 'fulfilled') {
        setPagosRegistrados(resultados[4].value);
        setErrorPagos('');
      } else {
        setErrorPagos(resultados[4].reason?.message || 'Consulta fallida.');
      }
      setAusencias(resultados[6].status === 'fulfilled' ? resultados[6].value : null);
      if (resultados[5].status === 'fulfilled' && resultados[5].value?.bcv_usd) {
        setTasaBcv(Number(resultados[5].value.bcv_usd) || 0);
      }
    } catch (e) {
      toast.error('Error al sincronizar datos', e.message);
    } finally {
      setCargando(false);
    }
  }, [toast]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  useRealtimeRecarga(cargarDatos, {
    tablas: ['periodos_nomina', 'nomina_detalles', 'escoltas', 'ajustes_sistema', 'pagos', 'permisos'],
  });

  // Mapas y memorias de Nómina
  const periodoActivo = useMemo(() => periodos.find((p) => p.id === periodoId) || null, [periodos, periodoId]);
  const sugerirDias = (escoltaId, periodo = periodoActivo) =>
    ausencias ? diasSinDescanso(periodo, escoltaId, ausencias.permisos, ausencias.rotacion) : null;
  const diasSugeridos = sugerirDias(formDetalle.escolta_id);

  const detallesDelPeriodo = useMemo(() => detalles.filter((d) => d.periodo_id === periodoId), [detalles, periodoId]);
  const escoltasPorId = useMemo(() => Object.fromEntries(escoltas.map((e) => [e.id, e])), [escoltas]);
  const equipos = useMemo(() => catalogoEquipos(equiposGuardados), [equiposGuardados]);
  const detallesPorEquipo = useMemo(() => {
    const ids = new Set(equipos.map(({ id }) => id));
    const grupos = new Map([['todos', detallesDelPeriodo]]);
    for (const detalle of detallesDelPeriodo) {
      const persona = escoltasPorId[detalle.escolta_id];
      const categoria = persona && categoriaEquipo(persona);
      const id = ids.has(categoria) && categoria !== 'todos' ? categoria : 'sin-equipo';
      const grupo = grupos.get(id) ?? [];
      grupo.push(detalle);
      grupos.set(id, grupo);
    }
    return grupos;
  }, [detallesDelPeriodo, equipos, escoltasPorId]);
  const equiposVisibles = detallesPorEquipo.has('sin-equipo')
    ? [...equipos, { id: 'sin-equipo', label: 'Sin equipo', icon: UsersRound }]
    : equipos;
  const equipoActual = equiposVisibles.find(({ id }) => id === equipoId) ?? equiposVisibles[0];
  const detallesVisibles = detallesPorEquipo.get(equipoActual.id) ?? [];
  const totalVisibleNomina = detallesVisibles.reduce((acc, d) => acc + totalNomina(d), 0);
  const pagosPorPersona = useMemo(() => {
    const porPersona = new Map();
    for (const pago of pagosRegistrados) {
      if (pago.periodo_id !== periodoId || !['registrado', 'confirmado'].includes(pago.estado)) continue;
      const resumen = porPersona.get(pago.escolta_id) ?? { registrado: 0, confirmado: 0 };
      resumen[pago.estado] += Number(pago.monto) || 0;
      porPersona.set(pago.escolta_id, resumen);
    }
    return porPersona;
  }, [pagosRegistrados, periodoId]);
  const saldoPorRegistrar = (detalle, abonos) => detalle.estado === 'pagado' ? 0
    : Math.max(0, Math.round((totalNomina(detalle) - (abonos?.registrado || 0) - (abonos?.confirmado || 0)) * 100) / 100);
  const mostrarEstadoDetalle = (detalle) => {
    const abonos = pagosPorPersona.get(detalle.escolta_id);
    const porConfirmar = !errorPagos && detalle.estado !== 'pagado' && abonos?.registrado > 0 && saldoPorRegistrar(detalle, abonos) === 0;
    return <Badge tone={porConfirmar ? 'amarillo' : estadoTone(detalle.estado)}>{porConfirmar ? 'Por confirmar' : estadoLabel(detalle.estado)}</Badge>;
  };
  const columnaPagos = {
    key: 'pagos_registrados', label: 'Pagos',
    render: (fila) => {
      const resumen = pagosPorPersona.get(fila.escolta_id);
      if (errorPagos) return 'No disponible';
      if (!resumen) return '—';
      const saldo = saldoPorRegistrar(fila, resumen);
      return <div className="space-y-1 text-xs">
        {resumen.registrado !== 0 && <p>{formatearMoneda(resumen.registrado)} · Por confirmar</p>}
        {resumen.confirmado !== 0 && <p className="text-emerald-400">{formatearMoneda(resumen.confirmado)} · Confirmado</p>}
        {saldo > 0 && <p className="font-semibold text-amber-300">Saldo por registrar: {formatearMoneda(saldo)}</p>}
      </div>;
    },
  };

  const opcionesEscoltaDetalle = useMemo(() => {
    const yaIncluidas = new Set(detallesDelPeriodo.map((d) => d.escolta_id));
    return escoltas.filter((e) => (editandoDetalle ? e.id === editandoDetalle.escolta_id || !yaIncluidas.has(e.id) : !yaIncluidas.has(e.id)));
  }, [detallesDelPeriodo, escoltas, editandoDetalle]);

  const personalDisponibleParaNomina = useMemo(() => {
    const yaEnNomina = new Set(periodoPendiente ? [] : detallesDelPeriodo.map((d) => d.escolta_id));
    return escoltas.filter((e) => !yaEnNomina.has(e.id) && e.estado !== 'inactivo');
  }, [detallesDelPeriodo, escoltas, periodoPendiente]);

  const personalFiltradoMasivo = useMemo(() => {
    const q = busquedaMasiva.trim().toLowerCase();
    if (!q) return personalDisponibleParaNomina;
    return personalDisponibleParaNomina.filter((e) => {
      const nom = `${e.nombres || ''} ${e.apellidos || ''}`.toLowerCase();
      const ced = (e.cedula || '').toLowerCase();
      const cod = (e.codigo || '').toLowerCase();
      const car = (e.cargo || '').toLowerCase();
      return nom.includes(q) || ced.includes(q) || cod.includes(q) || car.includes(q);
    });
  }, [personalDisponibleParaNomina, busquedaMasiva]);

  // Funciones Nómina
  const abrirPeriodo = () => {
    const sugerido = sugerirPeriodoQuincenal(periodos);
    setFrecuenciaPeriodo('quincenal');
    setFormPeriodo(sugerido);
    setErrores({});
    setModalPeriodo(true);
  };

  const cambiarFrecuencia = (frecuencia) => {
    setFrecuenciaPeriodo(frecuencia);
    setErrores({});
    if (frecuencia === 'personalizado') return;
    if (frecuencia === 'quincenal') {
      setFormPeriodo(sugerirPeriodoQuincenal(periodos));
      return;
    }
    const ultimaFecha = periodos.map(({ fecha_fin }) => fecha_fin).filter(Boolean).sort().at(-1);
    const referencia = ultimaFecha ? fechaRotacion(ultimaFecha, 1) : hoyISO();
    const corte = sugerirCorte(frecuencia, referencia);
    setFormPeriodo(corte.fecha_inicio <= ultimaFecha
      ? sugerirCorte(frecuencia, fechaRotacion(corte.fecha_fin, 1))
      : corte);
  };

  const abrirCargaMasiva = (borrador = null) => {
    if (!borrador && periodoActivo?.estado !== 'abierto') {
      toast.warning('El periodo seleccionado no está abierto.');
      return;
    }
    const yaEnPeriodo = new Set(borrador ? [] : detallesDelPeriodo.map((d) => d.escolta_id));
    const disponibles = escoltas.filter((e) => !yaEnPeriodo.has(e.id) && e.estado !== 'inactivo');
    setSeleccionadosMasivos(new Set(disponibles.map((e) => e.id)));
    setSueldosMasivos(Object.fromEntries(disponibles.filter((e) => Number(e.sueldo_base) > 0).map((e) => [e.id, String(e.sueldo_base)])));
    setSueldoComun('');
    setBusquedaMasiva('');
    setPeriodoPendiente(borrador);
    setModalMasivo(true);
  };

  const cerrarCargaMasiva = () => {
    if (guardando) return;
    setModalMasivo(false);
    setPeriodoPendiente(null);
  };

  const toggleSeleccionUno = (id) => {
    setSeleccionadosMasivos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSeleccionTodos = () => {
    if (seleccionadosMasivos.size === personalDisponibleParaNomina.length) {
      setSeleccionadosMasivos(new Set());
    } else {
      setSeleccionadosMasivos(new Set(personalDisponibleParaNomina.map((e) => e.id)));
    }
  };

  const guardarCargaMasiva = async () => {
    if (seleccionadosMasivos.size === 0) {
      toast.warning('Selecciona al menos un integrante para agregar a la nómina.');
      return;
    }
    if (!periodoPendiente && periodoActivo?.estado !== 'abierto') {
      toast.warning('No hay un periodo abierto seleccionado.');
      return;
    }
    if (!ausencias) {
      toast.warning('No se pudieron consultar los permisos y descansos del período.');
      return;
    }
    if (faltanSueldos) {
      toast.warning('Completa el sueldo base del período para cada integrante seleccionado.');
      return;
    }
    try {
      setGuardando(true);
      const registros = Array.from(seleccionadosMasivos, (escoltaId) => ({
        escolta_id: escoltaId,
        sueldo_base: leerSueldoBase(sueldosMasivos[escoltaId]),
        dias_trabajados: sugerirDias(escoltaId, periodoPendiente || periodoActivo),
      }));
      if (periodoPendiente) {
        const creado = await apiFetch('/nominas/periodos', {
          method: 'POST', body: { ...periodoPendiente, integrantes: registros },
        });
        setPeriodos((actuales) => actuales.some(({ id }) => id === creado.id) ? actuales : [creado, ...actuales]);
        setPeriodoId(creado.id);
        toast.success('Período creado con su personal');
      } else {
        await crearVarios(TABLAS.detallesNomina, registros.map((registro) => ({
          ...registro, periodo_id: periodoActivo.id, bonos: 0, descuentos: 0, horas_extras: 0, estado: 'pendiente',
        })));
        toast.success(`${registros.length} integrante(s) agregado(s) a la nómina`);
      }
      setModalMasivo(false);
      setPeriodoPendiente(null);
      setSeleccionadosMasivos(new Set());
      await cargarDatos();
    } catch (e) {
      toast.error('Error al agregar personal masivo', e.message);
    } finally {
      setGuardando(false);
    }
  };

  const guardarPeriodo = () => {
    if (periodos.some((periodo) => periodo.estado === 'abierto')) {
      toast.warning('Cierra la nómina abierta antes de abrir otro período.');
      return;
    }
    const err = {};
    if (!formPeriodo.nombre.trim()) err.nombre = 'Indica el nombre del periodo.';
    if (!formPeriodo.fecha_inicio) err.fecha_inicio = 'Indica la fecha de inicio.';
    if (!formPeriodo.fecha_fin) err.fecha_fin = 'Indica la fecha de fin.';
    if (formPeriodo.fecha_fin && formPeriodo.fecha_inicio && formPeriodo.fecha_fin < formPeriodo.fecha_inicio) {
      err.fecha_fin = 'El fin no puede ser anterior al inicio.';
    }
    if (!err.fecha_inicio && !err.fecha_fin && periodos.some((periodo) =>
      periodo.fecha_inicio <= formPeriodo.fecha_fin && periodo.fecha_fin >= formPeriodo.fecha_inicio)) {
      err.fecha_inicio = 'El rango coincide con un período de nómina existente.';
    }
    if (Object.keys(err).length) {
      setErrores(err);
      return;
    }
    setModalPeriodo(false);
    abrirCargaMasiva({ nombre: formPeriodo.nombre.trim(), fecha_inicio: formPeriodo.fecha_inicio, fecha_fin: formPeriodo.fecha_fin });
  };

  const cerrarPeriodo = async () => {
    if (!periodoActivo) return;
    try {
      setGuardando(true);
      await actualizar(TABLAS.periodosNomina, periodoActivo.id, {
        estado: 'cerrado',
        cerrado_at: new Date().toISOString(),
      });
      toast.success('Periodo cerrado', 'Ahora se encuentra listo para procesar pagos.');
      setConfirmarCierre(false);
      cargarDatos();
    } catch (e) {
      toast.error('No se pudo cerrar el periodo', e.message);
    } finally {
      setGuardando(false);
    }
  };

  const abrirNuevoDetalle = () => {
    const abierto = periodoActivo?.estado === 'abierto'
      ? periodoActivo
      : periodos.find((periodo) => periodo.estado === 'abierto');
    if (!abierto) {
      abrirPeriodo();
      return;
    }
    setPeriodoId(abierto.id);
    mostrarNuevoDetalle();
  };

  const mostrarNuevoDetalle = () => {
    setEditandoDetalle(null);
    setFormDetalle(FORM_DETALLE);
    setErrores({});
    setModalDetalle(true);
  };

  const abrirEdicionDetalle = (detalle) => {
    const dias = detalle.dias_trabajados;
    const maximo = sugerirDias(detalle.escolta_id);
    setEditandoDetalle(detalle);
    setFormDetalle({
      escolta_id: detalle.escolta_id,
      sueldo_base: String(detalle.sueldo_base ?? ''),
      bonos: String(Math.round(((Number(detalle.bonos) || 0) - leerBonoPermanente(detalle)) * 100) / 100),
      bono_permanente: String(leerBonoPermanente(detalle)),
      descuentos: String(detalle.descuentos ?? ''),
      horas_extras: String(detalle.horas_extras ?? ''),
      dias_trabajados: String(dias == null ? maximo ?? '' : Math.min(dias, maximo ?? dias)),
    });
    setErrores({});
    setModalDetalle(true);
  };

  const guardarDetalle = async () => {
    const puedeGuardar = editandoDetalle
      ? editandoDetalle.periodo_id === periodoActivo?.id && editandoDetalle.estado !== 'pagado'
        && ['abierto', 'cerrado'].includes(periodoActivo.estado)
      : periodoActivo?.estado === 'abierto';
    if (!puedeGuardar) {
      toast.warning(editandoDetalle ? 'Solo se pueden corregir recibos sin liquidar.' : 'Selecciona un período abierto para agregar personal.');
      return;
    }
    if (!formDetalle.escolta_id) {
      setErrores({ escolta_id: 'Selecciona un integrante.' });
      return;
    }
    const dias = Number(formDetalle.dias_trabajados);
    if (!/^\d+(?:\.\d{1,2})?$/.test(formDetalle.dias_trabajados) || dias < 0 || dias > (diasSugeridos ?? 31)) {
      setErrores({ dias_trabajados: diasSugeridos == null
        ? 'Indica los días trabajados.' : `Indica un valor de 0 a ${diasSugeridos}, descontando permisos y descansos.` });
      return;
    }
    const bonosValidos = [formDetalle.bonos, formDetalle.bono_permanente]
      .every((valor) => !valor || (/^\d+(?:\.\d{1,2})?$/.test(valor) && Number(valor) <= 1_000_000_000));
    if (!bonosValidos) {
      toast.warning('Indica importes positivos de hasta dos decimales para los bonos.');
      return;
    }
    try {
      setGuardando(true);
      const permanente = Number(formDetalle.bono_permanente) || 0;
      const notas = (editandoDetalle?.notas || '').replace(MARCA_BONO_PERMANENTE, '');
      const datos = {
        periodo_id: editandoDetalle?.periodo_id ?? periodoId,
        escolta_id: periodoActivo.estado === 'cerrado' ? editandoDetalle.escolta_id : formDetalle.escolta_id,
        sueldo_base: Number(formDetalle.sueldo_base) || 0,
        bonos: sumarBonos(formDetalle),
        notas: (permanente > 0 ? `[BONO_PERMANENTE:${permanente.toFixed(2)}] ` + notas : notas) || null,
        descuentos: Number(formDetalle.descuentos) || 0,
        horas_extras: Number(formDetalle.horas_extras) || 0,
        dias_trabajados: dias,
        estado: 'pendiente',
      };

      if (editandoDetalle) {
        await actualizar(TABLAS.detallesNomina, editandoDetalle.id, datos, [
          { column: 'estado', op: 'neq', value: 'pagado' },
        ]);
        toast.success('Detalle actualizado');
      } else {
        await crear(TABLAS.detallesNomina, datos);
        toast.success('Integrante agregado a la nómina');
      }
      setModalDetalle(false);
      cargarDatos();
    } catch (e) {
      toast.error('No se pudo guardar el detalle', e.message);
    } finally {
      setGuardando(false);
    }
  };

  const revisarAbonos = (detalle) => {
    const pagos = pagosRegistrados.filter((pago) => pago.escolta_id === detalle.escolta_id
      && pago.periodo_id === detalle.periodo_id && pago.estado === 'registrado');
    if (!pagos.length) return;
    setAbonosAConfirmar({ detalle, ids: pagos.map(({ id }) => id),
      total: pagos.reduce((suma, pago) => suma + (Number(pago.monto) || 0), 0) });
  };

  const confirmarAbonosRegistrados = async () => {
    if (!abonosAConfirmar || guardando) return;
    const { detalle, ids } = abonosAConfirmar;
    setGuardando(true);
    try {
      const { data, error } = await supabase.from(TABLAS.pagos).update({ estado: 'confirmado' })
        .eq('periodo_id', detalle.periodo_id).eq('escolta_id', detalle.escolta_id)
        .eq('estado', 'registrado').in('id', ids).select('id');
      if (error) throw error;
      if (data?.length) toast.success('Abonos confirmados', 'Se actualizaron los registros existentes.');
      else toast.warning('Estos abonos ya cambiaron de estado.');
      setAbonosAConfirmar(null);
      await cargarDatos();
    } catch (error) {
      toast.error('No se pudieron confirmar los abonos', error.message);
    } finally { setGuardando(false); }
  };

  const resumenPago = (escoltaId, periodo) => {
    const detalle = detalles.find((d) => d.escolta_id === escoltaId && d.periodo_id === periodo);
    if (!detalle || errorPagos) return null;
    const abonado = pagosRegistrados
      .filter((pago) => pago.escolta_id === escoltaId && pago.periodo_id === periodo && pago.estado !== 'anulado')
      .reduce((total, pago) => total + (Number(pago.monto) || 0), 0);
    const neto = totalNomina(detalle);
    return {
      neto,
      abonado,
      saldo: detalle.estado === 'pagado' ? 0 : Math.max(0, Math.round((neto - abonado) * 100) / 100),
    };
  };

  const saldoSeleccionado = resumenPago(formPago.escolta_id, formPago.periodo_id);

  const seleccionarPago = (escoltaId, periodo) => {
    const saldo = resumenPago(escoltaId, periodo)?.saldo;
    setFormPago((actual) => {
      const tasa = Number(actual.tasa) || tasaBcv || 0;
      return {
        ...actual,
        escolta_id: escoltaId,
        periodo_id: periodo,
        monto: saldo > 0 ? String(saldo) : '',
        monto_bs: saldo > 0 && tasa > 0 ? String(Math.round(saldo * tasa * 100) / 100) : '',
      };
    });
    setErrores({});
  };

  const abrirNuevoPago = (detalle = null) => {
    const periodo = detalle?.periodo_id || periodoId || periodos[0]?.id || '';
    const escoltaId = detalle?.escolta_id || '';
    const saldo = resumenPago(escoltaId, periodo)?.saldo;
    if (detalle && saldo === 0) return;
    setFormPago({
      ...FORM_PAGO,
      periodo_id: periodo,
      escolta_id: escoltaId,
      monto: saldo > 0 ? String(saldo) : '',
      monto_bs: saldo > 0 && tasaBcv > 0 ? String(Math.round(saldo * tasaBcv * 100) / 100) : '',
      tasa: tasaBcv > 0 ? String(tasaBcv) : '',
      fecha_pago: hoyISO(),
    });
    setErrores({});
    setModalPago(true);
  };

  const guardarPago = async () => {
    if (guardando || errorPagos || saldoSeleccionado?.saldo === 0) return;
    const esBs = formPago.moneda === 'BS';
    const tasaUsada = Number(formPago.tasa) || 0;
    const montoBsNum = Number(formPago.monto_bs) || 0;
    const montoUsd = esBs && tasaUsada > 0 && montoBsNum > 0
      ? Math.round((montoBsNum / tasaUsada) * 100) / 100
      : Number(formPago.monto);

    if (!formPago.escolta_id || !formPago.periodo_id || !Number.isFinite(montoUsd) || montoUsd <= 0 || (esBs && (!tasaUsada || montoBsNum <= 0))) {
      setErrores({
        escolta_id: !formPago.escolta_id ? 'Selecciona un trabajador' : undefined,
        monto: !Number.isFinite(montoUsd) || montoUsd <= 0 ? 'Ingresa un monto válido mayor que cero' : undefined,
        monto_bs: esBs && montoBsNum <= 0 ? 'Ingresa el monto en bolívares' : undefined,
        tasa: esBs && tasaUsada <= 0 ? 'Indica la tasa BCV' : undefined,
      });
      return;
    }
    if (formPago.estado !== 'anulado' && saldoSeleccionado && montoUsd > saldoSeleccionado.saldo) {
      setErrores({ [esBs ? 'monto_bs' : 'monto']: 'El abono supera el saldo pendiente.' });
      return;
    }
    try {
      setGuardando(true);
      const comprobanteMeta = codificarMetaPago({
        moneda: formPago.moneda,
        montoOriginal: esBs ? montoBsNum : montoUsd,
        montoBs: esBs ? montoBsNum : (tasaUsada > 0 ? montoUsd * tasaUsada : null),
        tasa: tasaUsada > 0 ? tasaUsada : null,
      });
      const payloadPago = {
        periodo_id: formPago.periodo_id,
        escolta_id: formPago.escolta_id,
        monto: montoUsd,
        fecha_pago: formPago.fecha_pago,
        metodo: formPago.metodo,
        referencia: formPago.referencia.trim() || null,
        comprobante_url: comprobanteMeta,
        estado: formPago.estado,
      };
      await crear(TABLAS.pagos, payloadPago);

      toast.success('Pago registrado correctamente', `Monto: ${esBs ? `${montoBsNum.toFixed(2)} Bs.` : `$${montoUsd.toFixed(2)} USD`}`);
      setModalPago(false);
      await cargarDatos();
    } catch (e) {
      toast.error('No se pudo registrar el pago', e.message);
    } finally {
      setGuardando(false);
    }
  };

  const periodosPagables = pagarNomina.abierta ? periodos.filter((periodo) =>
    periodo.estado === 'cerrado' && detalles.some((detalle) => detalle.periodo_id === periodo.id && detalle.estado !== 'pagado')
  ) : [];
  const periodoPago = periodosPagables.find(({ id }) => id === periodoPagoId) || periodosPagables[0];
  const bonoAnterior = !editandoDetalle && periodoActivo && formDetalle.escolta_id
    ? leerBonoPermanente(detalles.filter((detalle) => detalle.escolta_id === formDetalle.escolta_id)
      .map((detalle) => ({ detalle, periodo: periodos.find(({ id }) => id === detalle.periodo_id) }))
      .filter(({ periodo }) => periodo && periodo.estado !== 'abierto' && periodo.fecha_fin < periodoActivo.fecha_inicio)
      .sort((a, b) => b.periodo.fecha_fin.localeCompare(a.periodo.fecha_fin))[0]?.detalle)
    : 0;
  const cerrarPagoLote = () => {
    if (guardando || consultaLote) return;
    setLotePago(null);
    setPeriodoPagoId('');
    if (pagarNomina.abierta) pagarNomina.cerrar();
  };

  const abrirPagoLote = async (periodo) => {
    if (!puedeEditar || consultaLote || guardando || periodo?.estado !== 'cerrado') return;
    const sinNeto = detalles.filter((d) => d.periodo_id === periodo.id && d.estado !== 'pagado' && totalNomina(d) <= 0).length;
    if (sinNeto) {
      toast.warning('El lote requiere revisión', `${sinNeto} recibos pendientes tienen neto cero o negativo. Corrige sus conceptos en Nómina.`);
      return;
    }
    setConsultaLote(true);
    try {
      const resumen = await api.consultarPagoPeriodo(periodo.id);
      setLotePago({
        ...resumen, id: periodo.id, nombre: periodo.nombre,
        fecha_pago: hoyISO(), metodo: 'transferencia', referencia: '',
      });
    } catch (error) {
      toast.error('No se pudo preparar el lote', error.message);
      await cargarDatos();
    } finally {
      setConsultaLote(false);
    }
  };

  const registrarPagoLote = async () => {
    if (!lotePago?.fecha_pago || lotePago.fecha_pago > hoyISO() || guardando) return;
    setGuardando(true);
    try {
      const resultado = await api.pagarPeriodo(lotePago.id, {
        confirmacion: lotePago.confirmacion,
        fecha_pago: lotePago.fecha_pago,
        metodo: lotePago.metodo,
        referencia: lotePago.referencia.trim(),
      });
      setLotePago(null);
      setPeriodoPagoId('');
      if (pagarNomina.abierta) pagarNomina.cerrar();
      toast.success('Lote de nómina registrado',
        `${resultado.pagos_creados} nuevos · ${formatearMoneda(resultado.total_pagado)} · ${resultado.pagos_conciliados} ya registrados`);
      await cargarDatos();
    } catch (error) {
      toast.error('No se pudo registrar el lote', error.message);
      await cargarDatos();
    } finally {
      setGuardando(false);
    }
  };

  const verPdfRecibos = async (renglones, archivo) => {
    if (preparandoPdf || !renglones.length) return;
    setPreparandoPdf(true);
    try {
      const recibos = renglones.map((recibo) => {
        const personal = escoltasPorId[recibo.escolta_id] || {};
        const periodo = periodos.find(({ id }) => id === recibo.periodo_id);
        const netoNum = recibo.total ?? totalNomina(recibo);
        const dias = recibo.dias_trabajados;
        const limite = recibo.estado === 'pagado' ? null : sugerirDias(recibo.escolta_id, periodo);
        const abonos = pagosRegistrados.reduce((totales, pago) => {
          if (pago.escolta_id === recibo.escolta_id && pago.periodo_id === recibo.periodo_id
            && ['registrado', 'confirmado'].includes(pago.estado)) {
            totales[pago.estado] += Number(pago.monto) || 0;
          }
          return totales;
        }, { registrado: 0, confirmado: 0 });
        return {
          nombre: nombreCompleto(personal),
          cedula: personal.cedula,
          codigo: personal.codigo,
          cargo: personal.cargo || personal.notas?.match(/\[CARGO:([^\]]+)\]/)?.[1],
          departamento: areaOperativa(personal.notas),
          periodo: periodo?.nombre || 'Periodo de nómina',
          fechaInicio: periodo?.fecha_inicio,
          fechaFin: periodo?.fecha_fin,
          diasTrabajados: dias == null ? null : Math.min(dias, limite ?? dias),
          abonos: errorPagos ? null : abonos.confirmado,
          abonosPorConfirmar: errorPagos ? null : abonos.registrado,
          estado: estadoLabel(recibo.estado),
          pagado: recibo.estado === 'pagado',
          fechaPago: recibo.pagado_at || null,
          sueldoBase: Number(recibo.sueldo_base ?? 0),
          bonos: Number(recibo.bonos ?? 0),
          horasExtras: Number(recibo.horas_extras ?? 0),
          descuentos: Number(recibo.descuentos ?? 0),
          netoNum,
          neto: formatearMoneda(netoNum),
          conceptos: [
            ['Sueldo base', formatearMoneda(recibo.sueldo_base ?? 0)],
            ['Bonos y primas', formatearMoneda(recibo.bonos ?? 0)],
            ['Horas extras', formatearMoneda(recibo.horas_extras ?? 0)],
            ['Deducciones', formatearMoneda(-(Number(recibo.descuentos) || 0))],
          ],
        };
      });
      const { generarRecibosNomina } = await import('../lib/reciboNominaPdf.js');
      const pdf = await generarRecibosNomina(recibos);
      setDocumentoPdf({ pdf, archivo });
    } catch {
      toast.error('No se pudo preparar el PDF de nómina.');
    } finally {
      setPreparandoPdf(false);
    }
  };

  const verPdfRecibo = (recibo) => {
    const tipo = recibo.estado === 'pagado' ? 'recibo' : 'detalle-nomina';
    return verPdfRecibos([recibo], `${tipo}-${escoltasPorId[recibo.escolta_id]?.codigo || 'personal'}.pdf`);
  };

  const verLoteRecibos = () => {
    const renglones = [...detallesVisibles].sort((a, b) => nombreCompleto(escoltasPorId[a.escolta_id])
      .localeCompare(nombreCompleto(escoltasPorId[b.escolta_id]), 'es'));
    verPdfRecibos(renglones, 'recibos-' + (periodoActivo?.fecha_inicio || periodoId) + (equipoActual.id === 'todos' ? '' : '-' + equipoActual.id) + '.pdf');
  };

  const periodosPorId = useMemo(() => Object.fromEntries(periodos.map((p) => [p.id, p])), [periodos]);

  const historialFiltrado = useMemo(() => {
    return pagosRegistrados.filter((p) => {
      if (filtroHistEscolta && p.escolta_id !== filtroHistEscolta) return false;
      const meta = decodificarMetaPago(p);
      if (filtroHistMoneda !== 'todas' && meta.moneda !== filtroHistMoneda) return false;
      if (filtroHistEstado !== 'todos' && p.estado !== filtroHistEstado) return false;
      const f = String(p.fecha_pago || '').slice(0, 10);
      if (filtroHistDesde && (!f || f < filtroHistDesde)) return false;
      if (filtroHistHasta && (!f || f > filtroHistHasta)) return false;
      return true;
    });
  }, [pagosRegistrados, filtroHistEscolta, filtroHistMoneda, filtroHistEstado, filtroHistDesde, filtroHistHasta]);

  const resumenHistorial = useMemo(() => {
    let totalUsdEq = 0;
    let totalUsd = 0;
    let totalBs = 0;
    for (const p of historialFiltrado) {
      if (p.estado === 'anulado') continue;
      const meta = decodificarMetaPago(p);
      totalUsdEq += meta.montoUsd;
      if (meta.moneda === 'BS') totalBs += meta.montoBs ?? 0;
      else totalUsd += meta.montoUsd;
    }
    return {
      totalUsdEq: Math.round(totalUsdEq * 100) / 100,
      totalUsd: Math.round(totalUsd * 100) / 100,
      totalBs: Math.round(totalBs * 100) / 100,
      cantidad: historialFiltrado.length,
    };
  }, [historialFiltrado]);

  const verPdfHistorialPagos = async (escoltaIdObjetivo = null) => {
    if (preparandoPdf) return;
    const lista = escoltaIdObjetivo
      ? pagosRegistrados.filter((p) => p.escolta_id === escoltaIdObjetivo)
      : historialFiltrado;
    if (!lista.length) {
      toast.warning('No hay pagos registrados para este trabajador o filtro.');
      return;
    }
    setPreparandoPdf(true);
    try {
      const { generarHistorialPagosPdf } = await import('../lib/historialPagosPdf.js');
      const trabajador = escoltaIdObjetivo ? escoltasPorId[escoltaIdObjetivo] || null : null;
      const pdf = await generarHistorialPagosPdf({
        pagos: lista,
        trabajador,
        periodosPorId,
        escoltasPorId,
        rango: !escoltaIdObjetivo && (filtroHistDesde || filtroHistHasta)
          ? { desde: filtroHistDesde, hasta: filtroHistHasta }
          : null,
      });
      const sufijo = trabajador?.codigo || (trabajador ? 'trabajador' : 'consolidado');
      setDocumentoPdf({ pdf, archivo: `historial-pagos-${sufijo}.pdf` });
    } catch (e) {
      toast.error('No se pudo generar el PDF de pagos', e?.message);
    } finally {
      setPreparandoPdf(false);
    }
  };

  const abrirWhatsappPagos = (escoltaIdObjetivo = null) => {
    const lista = escoltaIdObjetivo
      ? pagosRegistrados.filter((p) => p.escolta_id === escoltaIdObjetivo)
      : historialFiltrado;
    if (!lista.length) {
      toast.warning('No hay pagos registrados para generar el mensaje.');
      return;
    }
    const trabajador = escoltaIdObjetivo ? escoltasPorId[escoltaIdObjetivo] || null : null;
    const texto = mensajeHistorialPagosWhatsApp({
      pagos: lista,
      trabajador,
      periodosPorId,
      escoltasPorId,
    });
    setMensajeWs({
      titulo: trabajador ? `WhatsApp · ${nombreCompleto(trabajador)}` : 'WhatsApp · Resumen de Pagos',
      telefono: trabajador?.telefono || '',
      texto,
    });
  };

  return (
    <div className="space-y-6">
      <VistaPreviaPdf documento={documentoPdf} onClose={() => setDocumentoPdf(null)} />
      {importacion && <ImportarNominaModal periodo={importacion}
        detalles={detalles.filter((d) => d.periodo_id === importacion.id && d.estado !== 'pagado')}
        personas={escoltasPorId} recargar={cargarDatos} cerrar={() => setImportacion(null)} />}
      {errorPagos && <p role="alert" className="rounded-xl border border-amber-500/40 p-3 text-sm text-amber-300">No se pudieron consultar los pagos. {errorPagos}</p>}
      {/* Cabecera Principal */}
      <header className="space-y-4 border-b border-slate-800 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff8a00] to-[#ffd54a] p-0.5 shadow-md">
              <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-[#14171c]">
                <WalletCards className="h-5 w-5 text-[#ff8a00]" />
              </div>
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-white">
                Operaciones de nómina
              </h2>
              <p className="text-xs font-bold text-[#ff8a00] uppercase tracking-wider">
                Módulo Financiero Centralizado · Escoltas y Seguridad
              </p>
            </div>
          </div>
          <ReporteModulo key={pestanaActiva} archivo="nomina" cargarAmbitos={cargarReporte} />
        </div>

        {((puedeEditar && pestanaActiva === 'nomina') || role === 'admin') && (
          <div role="group" aria-label="Acciones de nómina" className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
            {puedeEditar && pestanaActiva === 'nomina' && (
              <>
                <Button variant="outline" leftIcon={Plus} onClick={abrirPeriodo}>
                  Nuevo Periodo
                </Button>
                <Button variant="primary" leftIcon={UsersRound}
                  disabled={cargando || guardando || !periodoActivo || periodoActivo.estado !== 'abierto'}
                  onClick={() => abrirCargaMasiva()}>
                  Cargar Personal ({personalDisponibleParaNomina.length})
                </Button>
                <Button variant="outline" leftIcon={Plus} disabled={cargando || guardando} onClick={abrirNuevoDetalle}>
                  Agregar Individual
                </Button>
                <Button variant="outline" leftIcon={FileSpreadsheet}
                  disabled={cargando || guardando || !['abierto', 'cerrado'].includes(periodoActivo?.estado)
                    || !detallesDelPeriodo.some((d) => d.estado !== 'pagado')}
                  onClick={() => setImportacion(periodoActivo)}>
                  Importar Excel
                </Button>
                {periodoActivo?.estado === 'cerrado' && (
                  <Button variant="success" leftIcon={Banknote} onClick={() => abrirPagoLote(periodoActivo)}
                    loading={consultaLote} disabled={cargando || guardando || !detallesDelPeriodo.some((d) => d.estado !== 'pagado')}>
                    Pagar período en lote
                  </Button>
                )}
                <Button variant="outline" leftIcon={Printer}
                  disabled={preparandoPdf || !detallesVisibles.length}
                  onClick={() => verPdfRecibos(detallesVisibles, `recibos-lote-${periodoActivo?.nombre || 'nomina'}.pdf`)}>
                  Imprimir recibos en lote ({detallesVisibles.length})
                </Button>
              </>
            )}
            {role === 'admin' && (
              <div className="sm:ml-auto">
                <BotonRestablecerModulo
                  modulo="nomina"
                  size="md"
                  label="Restablecer Nómina"
                  fullWidth
                  onRestablecido={async () => {
                    setPeriodoId('');
                    await cargarDatos();
                  }}
                />
              </div>
            )}
          </div>
        )}
      </header>

      {/* Vista resumida de acción rápida para teléfonos */}
      {pestanaActiva !== 'historial' && (
        <nav aria-label="Equipos del período" className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-[#0e1217] p-1.5">
          {equiposVisibles.map(({ id, label, icon: Icono, emoji }) => {
            const activo = equipoActual.id === id;
            return (
              <button key={id} type="button" aria-pressed={activo} onClick={() => setEquipoId(id)}
                className={`flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${activo
                  ? 'bg-gradient-to-r from-[#ff8a00] to-[#e67a00] text-black shadow-lg shadow-[#ff8a00]/20'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'}`}>
                {emoji ? <span aria-hidden="true" className="text-base">{emoji}</span>
                  : <Icono className={`h-4 w-4 ${activo ? 'text-black' : 'text-[#ff8a00]'}`} aria-hidden="true" />}
                {label}
                <span className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${activo ? 'bg-black/20' : 'bg-slate-800 text-slate-300'}`}>
                  {detallesPorEquipo.get(id)?.length ?? 0}
                </span>
              </button>
            );
          })}
        </nav>
      )}

      <div className={pestanaActiva === 'recibos' || pestanaActiva === 'historial' ? 'hidden' : telefono ? 'space-y-3' : 'space-y-3 md:hidden'}>
        <div className="rounded-2xl border border-slate-800 bg-[#161a22] p-4 shadow-md space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <WalletCards className="h-4 w-4 text-[#ff8a00]" />
              <span className="text-xs font-black uppercase text-slate-200">Nómina Activa</span>
            </div>
            {periodoActivo && (
              <Badge tone={periodoActivo.estado === 'cerrado' ? 'gris' : periodoActivo.estado === 'pagado' ? 'verde' : 'azul'}>
                {periodoActivo.estado.toUpperCase()}
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between">
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">
                {periodoActivo?.nombre || 'Periodo en curso'}
              </span>
              <strong className="text-lg font-black text-white">
                {formatearMoneda(totalVisibleNomina)}
              </strong>
            </div>
            {puedeEditar && (
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="primary" leftIcon={UsersRound} onClick={() => abrirCargaMasiva()} disabled={cargando || guardando || !periodoActivo || periodoActivo.estado !== 'abierto'}>
                  Cargar
                </Button>
                <Button size="sm" variant="outline" leftIcon={Plus} onClick={abrirNuevoDetalle} disabled={cargando || guardando}>
                  Agregar
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Botón para desplegar desglose completo bajo demanda en teléfonos */}
        <button
          type="button"
          onClick={() => setMostrarDesgloseMobile((prev) => !prev)}
          className="w-full flex items-center justify-between p-3.5 rounded-xl border border-slate-800 bg-[#14171c] hover:bg-slate-800/80 text-xs font-bold text-slate-200 shadow-sm transition-all"
        >
          <span className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#ff8a00]" />
            {mostrarDesgloseMobile ? 'Ocultar desglose de nómina' : `Ver desglose y recibos (${detallesVisibles.length} integrantes)`}
          </span>
          <span className="text-slate-400 font-mono text-xs">{mostrarDesgloseMobile ? '▲ Ocultar' : '▼ Expandir'}</span>
        </button>
      </div>

      {/* Contenedor completo: visible en desktop (md:block) o bajo demanda en móvil */}
      <div className={pestanaActiva === 'recibos' || pestanaActiva === 'historial' || mostrarDesgloseMobile ? 'space-y-6 block' : (telefono ? 'hidden' : 'hidden md:block') + ' space-y-6'}>
      {/* VISTA 1: CÁLCULO Y PERIODOS DE NÓMINA */}
      {pestanaActiva === 'nomina' && (
        <div className="space-y-6">
          {/* Selector de Periodo y Estadísticas */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
            <Card className="p-4 lg:col-span-2">
              <div className="space-y-3">
                <SelectorPeriodoNomina label="Período activo" periodos={periodos} valor={periodoId} onChange={setPeriodoId} />
                {periodoActivo?.estado === 'abierto' && puedeEditar && (
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={LockKeyhole}
                    onClick={() => setConfirmarCierre(true)}
                    className="whitespace-nowrap shrink-0 text-amber-400 border-amber-500/40"
                  >
                    Cerrar Periodo
                  </Button>
                )}
              </div>
            </Card>

            <StatCard
              centrada
              label={equipoActual.id === 'todos' ? 'Integrantes en período' : 'Integrantes del equipo'}
              value={formatearNumero(detallesVisibles.length)}
              help={periodoActivo ? `Estado: ${periodoActivo.estado}` : 'Sin periodo'}
            />
            <StatCard
              centrada
              label={equipoActual.id === 'todos' ? 'Total nómina' : 'Total del equipo'}
              value={formatearMoneda(totalVisibleNomina)}
              tone="brand"
              help="Monto neto a desembolsar"
            />
          </div>

          {/* Tabla de Detalle de Nómina */}
          <Card
            title={`Detalles de ${periodoActivo?.nombre || 'la Nómina'}`}
            description="Conceptos salariales individuales, bonificaciones, horas extras y deducciones."
          >
            {!cargando && detallesVisibles.length > 0 && detallesVisibles.every((fila) => !totalNomina(fila)) && (
              <p role="status" className="mb-4 rounded-xl border border-amber-500/40 p-3 text-sm text-amber-300">
                El neto de estas fichas está en cero. Revisa el sueldo base y los conceptos con Editar conceptos.
              </p>
            )}
            <DataTable
              columns={[
                {
                  key: 'escolta',
                  label: 'Personal',
                  primary: true,
                  render: (fila) => {
                    const esc = escoltasPorId[fila.escolta_id];
                    return (
                      <div className="flex items-center gap-3">
                        <FotoNomina persona={esc} />
                        <div>
                          <strong className="text-slate-100 block">{esc ? nombreCompleto(esc) : 'Personal sin asignar'}</strong>
                          <span className="text-xs text-slate-400 font-mono">{esc?.codigo || 'S/C'} · C.I. {esc?.cedula || '—'}</span>
                        </div>
                      </div>
                    );
                  },
                },
                { key: 'sueldo_base', label: 'Base ($)', render: (f) => formatearMoneda(f.sueldo_base) },
                { key: 'bonos', label: 'Bonos ($)', render: (f) => formatearMoneda(f.bonos), mobile: false },
                { key: 'horas_extras', label: 'Extras ($)', render: (f) => formatearMoneda(f.horas_extras), mobile: false },
                { key: 'descuentos', label: 'Deducciones ($)', render: (f) => <span className="text-rose-400">-{formatearMoneda(f.descuentos)}</span>, mobile: false },
                { key: 'total', label: 'Total Neto ($)', render: (f) => <strong className="text-emerald-400 font-bold">{formatearMoneda(totalNomina(f))}</strong> },
                columnaPagos,
                { key: 'estado', label: 'Estado', render: mostrarEstadoDetalle },
              ]}
              data={detallesVisibles}
              loading={cargando}
              emptyTitle="No hay integrantes en este periodo"
              emptyDescription="Comienza agregando personal con el botón superior."
              actions={(fila) => (
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={ReceiptText}
                    onClick={() => verPdfRecibo(fila)}
                    title="Imprimir Recibo"
                  >
                    Recibo
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={History}
                    onClick={() => verPdfHistorialPagos(fila.escolta_id)}
                    title="Ver PDF de historial de pagos de este trabajador"
                  >
                    Pagos
                  </Button>
                  {puedeEditar && fila.estado !== 'pagado' && ['abierto', 'cerrado'].includes(periodoActivo?.estado) && (
                    <Button
                      size="sm"
                      variant="outline"
                      leftIcon={Pencil}
                      onClick={() => abrirEdicionDetalle(fila)}
                      title="Editar Conceptos"
                    />
                  )}
                  {puedeEditar && !errorPagos && fila.estado !== 'pagado' && pagosPorPersona.get(fila.escolta_id)?.registrado > 0 && (
                    <Button size="sm" variant="outline" onClick={() => revisarAbonos(fila)}>Confirmar abonos</Button>
                  )}
                  {puedeEditar && !errorPagos && fila.estado !== 'pagado' && periodoActivo?.estado !== 'pagado'
                    && saldoPorRegistrar(fila, pagosPorPersona.get(fila.escolta_id)) > 0 && (
                    <Button
                      size="sm"
                      variant="primary"
                      leftIcon={CreditCard}
                      onClick={() => abrirNuevoPago(fila)}
                      title="Registrar Pago de esta Ficha"
                    >
                      Pagar
                    </Button>
                  )}
                </div>
              )}
            />
          </Card>
        </div>
      )}

      {/* VISTA 2: RECIBOS Y COMPROBANTES OFICIALES */}
      {pestanaActiva === 'recibos' && (
        <div className="space-y-6">
          <Card
            title="Emisión de Recibos de Nómina"
            subtitle="Selecciona el período y el equipo para imprimir sus recibos juntos o abrirlos individualmente."
            actions={<Button size="sm" leftIcon={Printer} onClick={verLoteRecibos}
              disabled={cargando || !detallesVisibles.length} loading={preparandoPdf}>Ver lote para imprimir</Button>}
          >
            <div className="mb-4 max-w-2xl">
              <SelectorPeriodoNomina label="Período de nómina" periodos={periodos} valor={periodoId} onChange={setPeriodoId} />
            </div>
            <DataTable
              columns={[
                {
                  key: 'escolta',
                  label: 'Titular',
                  primary: true,
                  render: (fila) => {
                    const esc = escoltasPorId[fila.escolta_id];
                    return (
                      <div className="flex items-center gap-3">
                        <FotoNomina persona={esc} />
                        <div>
                          <strong className="text-slate-100 block">{esc ? nombreCompleto(esc) : 'Personal sin asignar'}</strong>
                          <span className="text-xs text-slate-400 font-mono">{esc?.codigo || 'S/C'} · C.I. {esc?.cedula || '—'}</span>
                        </div>
                      </div>
                    );
                  },
                },
                {
                  key: 'periodo',
                  label: 'Periodo de Nómina',
                  render: (f) => {
                    const p = periodos.find((per) => per.id === f.periodo_id);
                    return p?.nombre || 'Periodo General';
                  },
                },
                { key: 'total', label: 'Neto a Percibir', render: (f) => <strong className="text-emerald-400">{formatearMoneda(totalNomina(f))}</strong> },
                columnaPagos,
                { key: 'estado', label: 'Estado', render: mostrarEstadoDetalle },
              ]}
              data={detallesVisibles}
              loading={cargando}
              emptyTitle="No hay recibos disponibles"
              emptyDescription="Los recibos se generarán a medida que agregues personal a la nómina."
              actions={(fila) => (
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={Printer}
                    onClick={() => verPdfRecibo(fila)}
                  >
                    Ver recibo PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={History}
                    onClick={() => verPdfHistorialPagos(fila.escolta_id)}
                    title="PDF historial de pagos del trabajador"
                  >
                    Historial PDF
                  </Button>
                </div>
              )}
            />
          </Card>
        </div>
      )}

      {/* VISTA 3: HISTORIAL DE PAGOS POR TRABAJADOR Y MULTIMONEDA (Bs / USD) */}
      {pestanaActiva === 'historial' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              centrada
              label="Total Pagado (Eq. USD)"
              value={fmtUsdPago(resumenHistorial.totalUsdEq)}
              tone="brand"
              help={`${resumenHistorial.cantidad} pago(s) en el filtro`}
            />
            <StatCard
              centrada
              label="Pagos en Dólares ($)"
              value={fmtUsdPago(resumenHistorial.totalUsd)}
              help="Desembolsado directamente en USD"
            />
            <StatCard
              centrada
              label="Pagos en Bolívares (Bs)"
              value={fmtBsPago(resumenHistorial.totalBs)}
              help="Desembolsado en Bs"
            />
            <StatCard
              centrada
              label="Operaciones"
              value={formatearNumero(resumenHistorial.cantidad)}
              help={filtroHistEscolta ? 'Trabajador seleccionado' : 'Todos los trabajadores'}
            />
          </div>

          <Card
            title="Historial de pagos"
            subtitle="Consulta cuánto se le ha pagado a cada trabajador, la moneda (Bs o $ USD), método, fecha, PDF oficial y mensaje de WhatsApp."
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {puedeEditar && (
                  <Button size="sm" variant="primary" leftIcon={Plus} onClick={() => abrirNuevoPago()}>
                    Registrar pago
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={FileText}
                  disabled={preparandoPdf || !historialFiltrado.length}
                  onClick={() => verPdfHistorialPagos(filtroHistEscolta || null)}
                >
                  {filtroHistEscolta ? 'PDF del trabajador' : 'PDF consolidado'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={MessageCircle}
                  disabled={!historialFiltrado.length}
                  onClick={() => abrirWhatsappPagos(filtroHistEscolta || null)}
                >
                  WhatsApp
                </Button>
              </div>
            }
          >
            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Select
                label="Trabajador"
                value={filtroHistEscolta}
                onChange={(e) => setFiltroHistEscolta(e.target.value)}
              >
                <option value="">Todos los trabajadores</option>
                {escoltas.map((esc) => (
                  <option key={esc.id} value={esc.id}>
                    {nombreCompleto(esc)} ({esc.codigo || 'S/C'})
                  </option>
                ))}
              </Select>
              <Select
                label="Tipo / Moneda"
                value={filtroHistMoneda}
                onChange={(e) => setFiltroHistMoneda(e.target.value)}
                options={[
                  { value: 'todas', label: 'Todas las monedas' },
                  { value: 'USD', label: 'Dólares ($ USD)' },
                  { value: 'BS', label: 'Bolívares (Bs)' },
                ]}
              />
              <Select
                label="Estado"
                value={filtroHistEstado}
                onChange={(e) => setFiltroHistEstado(e.target.value)}
                options={[{ value: 'todos', label: 'Todos los estados' }, ...OPCIONES_ESTADO_PAGO]}
              />
              <Input
                label="Desde"
                type="date"
                value={filtroHistDesde}
                onChange={(e) => setFiltroHistDesde(e.target.value)}
              />
              <Input
                label="Hasta"
                type="date"
                value={filtroHistHasta}
                onChange={(e) => setFiltroHistHasta(e.target.value)}
              />
            </div>

            <DataTable
              columns={[
                {
                  key: 'fecha_pago',
                  label: 'Fecha',
                  render: (f) => <span className="font-mono text-xs">{formatearFecha(f.fecha_pago)}</span>,
                },
                {
                  key: 'escolta',
                  label: 'Trabajador',
                  primary: true,
                  render: (f) => {
                    const esc = escoltasPorId[f.escolta_id];
                    return (
                      <div>
                        <strong className="text-slate-100 block">{esc ? nombreCompleto(esc) : 'Personal'}</strong>
                        <span className="text-xs text-slate-400 font-mono">{esc?.codigo || 'S/C'} · C.I. {esc?.cedula || '—'}</span>
                      </div>
                    );
                  },
                },
                {
                  key: 'periodo',
                  label: 'Período',
                  mobile: false,
                  render: (f) => periodosPorId[f.periodo_id]?.nombre || 'Pago directo',
                },
                {
                  key: 'tipo',
                  label: 'Tipo / Moneda',
                  render: (f) => {
                    const meta = decodificarMetaPago(f);
                    return (
                      <div className="space-y-1">
                        <Badge tone={meta.moneda === 'BS' ? 'azul' : 'verde'}>
                          {meta.moneda === 'BS' ? 'Bs · Bolívares' : '$ USD · Dólares'}
                        </Badge>
                        <p className="text-xs text-slate-400">
                          {meta.metodoLabel}
                          {meta.tasa ? ` · Tasa ${meta.tasa}` : ''}
                        </p>
                      </div>
                    );
                  },
                },
                {
                  key: 'referencia',
                  label: 'Referencia',
                  mobile: false,
                  render: (f) => f.referencia || '—',
                },
                {
                  key: 'monto',
                  label: 'Monto pagado',
                  render: (f) => {
                    const meta = decodificarMetaPago(f);
                    return (
                      <div className="font-mono">
                        {meta.moneda === 'BS' && meta.montoBs ? (
                          <>
                            <strong className="block text-sky-300">{fmtBsPago(meta.montoBs)}</strong>
                            <span className="text-xs text-slate-400">Eq. {fmtUsdPago(meta.montoUsd)}</span>
                          </>
                        ) : (
                          <strong className="text-emerald-400">{fmtUsdPago(meta.montoUsd)}</strong>
                        )}
                      </div>
                    );
                  },
                },
                {
                  key: 'estado',
                  label: 'Estado',
                  render: (f) => <Badge tone={estadoTone(f.estado)}>{estadoLabel(f.estado)}</Badge>,
                },
              ]}
              data={historialFiltrado}
              loading={cargando}
              emptyTitle="No hay pagos registrados"
              emptyDescription="Los pagos individuales o por lote aparecerán aquí con su moneda, fecha, PDF y WhatsApp."
              actions={(fila) => (
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={FileText}
                    onClick={() => verPdfHistorialPagos(fila.escolta_id)}
                    title="Generar PDF completo de pagos de este trabajador"
                  >
                    PDF
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={MessageCircle}
                    onClick={() => abrirWhatsappPagos(fila.escolta_id)}
                    title="Preparar mensaje de WhatsApp con emojis"
                  >
                    WhatsApp
                  </Button>
                </div>
              )}
            />
          </Card>
        </div>
      )}
      </div>

      <Modal open={Boolean(lotePago) || pagarNomina.abierta} title="Registrar pago en lote"
        onClose={cerrarPagoLote}
        onBack={pagarNomina.abierta ? pagarNomina.volver : undefined}
        backDisabled={guardando || consultaLote}
        footer={lotePago && (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={guardando} onClick={cerrarPagoLote}>Cancelar</Button>
            <Button variant="success" leftIcon={Banknote} loading={guardando}
              disabled={!lotePago.fecha_pago || lotePago.fecha_pago > hoyISO()} onClick={registrarPagoLote}>
              Confirmar pagos registrados
            </Button>
          </div>
        )}>
        {pagarNomina.abierta && !lotePago && (
          cargando ? <p role="status">Cargando períodos…</p> : periodoPago ? (
            <div className="space-y-4">
              <Select label="Período de nómina" value={periodoPago.id} disabled={consultaLote}
                onChange={(e) => setPeriodoPagoId(e.target.value)}>
                {periodosPagables.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
              </Select>
              <Button onClick={() => abrirPagoLote(periodoPago)} loading={consultaLote}>Revisar pagos</Button>
            </div>
          ) : <p>No hay períodos cerrados con pagos pendientes.</p>
        )}
        {lotePago && (
          <div className="space-y-4">
            <p className="font-semibold">{lotePago.nombre}</p>
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-700 p-3 text-sm">
              <div><p>Pagos nuevos</p><strong>{lotePago.nuevos}</strong></div>
              <div><p>Total de pagos nuevos</p><strong>{formatearMoneda(lotePago.total_nuevo)}</strong></div>
              {lotePago.existentes > 0 && <p className="col-span-2">{lotePago.existentes} integrantes ya tienen abonos que se aplicarán al saldo.</p>}
            </div>
            <p className="text-sm text-slate-400">Confirma cuando los pagos se hayan realizado. Esta acción actualiza los recibos y el estado del periodo.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Fecha del pago" type="date" max={hoyISO()} value={lotePago.fecha_pago} disabled={guardando}
                onChange={(e) => setLotePago((prev) => ({ ...prev, fecha_pago: e.target.value }))} />
              <Select label="Método" value={lotePago.metodo} disabled={guardando} options={METODOS_PAGO}
                onChange={(e) => setLotePago((prev) => ({ ...prev, metodo: e.target.value }))} />
            </div>
            <Input label="Referencia del lote (opcional)" maxLength={100} value={lotePago.referencia} disabled={guardando}
              onChange={(e) => setLotePago((prev) => ({ ...prev, referencia: e.target.value }))} />
          </div>
        )}
      </Modal>

      {/* MODAL CREAR PERIODO */}
      <Modal
        open={modalPeriodo}
        onClose={() => setModalPeriodo(false)}
        title="Crear Nuevo Periodo de Nómina"
        description="Establece el rango de fechas para el cálculo salarial."
        footer={
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button onClick={guardarPeriodo} loading={guardando} fullWidth className="sm:w-auto">
              Continuar a la selección de personal
            </Button>
            <Button variant="outline" onClick={() => setModalPeriodo(false)} disabled={guardando} fullWidth className="sm:w-auto">
              Cancelar
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Select label="Frecuencia del corte" value={frecuenciaPeriodo} options={FRECUENCIAS}
            onChange={(e) => cambiarFrecuencia(e.target.value)} />
          <Input
            label="Nombre del Periodo" maxLength={150}
            placeholder="Ej. Quincena 01-15 Diciembre 2026"
            required
            value={formPeriodo.nombre}
            error={errores.nombre}
            onChange={(e) => setFormPeriodo((p) => ({ ...p, nombre: e.target.value }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Fecha de Inicio"
              type="date"
              required
              value={formPeriodo.fecha_inicio}
              error={errores.fecha_inicio}
              onChange={(e) => {
                const nuevaInicio = e.target.value;
                setFormPeriodo((p) => {
                  const sugerido = generarNombrePeriodo(nuevaInicio, p.fecha_fin);
                  return { ...p, fecha_inicio: nuevaInicio, ...(sugerido ? { nombre: sugerido } : {}) };
                });
              }}
            />
            <Input
              label="Fecha de Fin"
              type="date"
              required
              value={formPeriodo.fecha_fin}
              error={errores.fecha_fin}
              onChange={(e) => {
                const nuevaFin = e.target.value;
                setFormPeriodo((p) => {
                  const sugerido = generarNombrePeriodo(p.fecha_inicio, nuevaFin);
                  return { ...p, fecha_fin: nuevaFin, ...(sugerido ? { nombre: sugerido } : {}) };
                });
              }}
            />
          </div>
        </div>
      </Modal>

      {/* MODAL CARGA MASIVA DE PERSONAL */}
      <Modal
        open={modalMasivo}
        onClose={cerrarCargaMasiva}
        title="Cargar Personal a la Nómina"
        description="Aplica un monto común a los sueldos pendientes y ajusta cualquier importe individual antes de guardar este período."
        size="lg"
        footer={
          <div className="flex flex-col gap-2 sm:flex-row-reverse sm:items-center sm:justify-between w-full">
            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <Button
                variant="primary"
                onClick={guardarCargaMasiva}
                loading={guardando}
                disabled={guardando || seleccionadosMasivos.size === 0 || faltanSueldos > 0}
                fullWidth
                className="sm:w-auto"
              >
                {periodoPendiente ? 'Crear período con ' : 'Agregar '}{seleccionadosMasivos.size} {seleccionadosMasivos.size === 1 ? 'integrante' : 'integrantes'}
              </Button>
              <Button
                variant="outline"
                onClick={cerrarCargaMasiva}
                disabled={guardando}
                fullWidth
                className="sm:w-auto"
              >
                Cancelar
              </Button>
            </div>
            <span className="text-xs text-slate-400 text-center sm:text-left">
              {seleccionadosMasivos.size} de {personalDisponibleParaNomina.length} disponible(s) seleccionado(s)
              {faltanSueldos > 0 && <span className="block text-amber-300">{faltanSueldos} sin sueldo base válido</span>}
            </span>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Barra de Búsqueda */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por nombre, apellido, cédula o código..."
              value={busquedaMasiva}
              onChange={(e) => setBusquedaMasiva(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 pl-9 pr-8 py-2.5 text-sm text-slate-100 placeholder-slate-400 focus:border-[#ff8a00] focus:outline-none"
            />
            {busquedaMasiva && (
              <button
                type="button"
                onClick={() => setBusquedaMasiva('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Barra de Selección Maestra */}
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#14171d] px-4 py-2.5">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={personalDisponibleParaNomina.length > 0 && seleccionadosMasivos.size === personalDisponibleParaNomina.length}
                onChange={toggleSeleccionTodos}
                className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-[#ff8a00] focus:ring-[#ff8a00] focus:ring-offset-0 cursor-pointer"
              />
              <span className="text-xs font-bold text-slate-200">
                Seleccionar Todo ({personalDisponibleParaNomina.length} disponibles)
              </span>
            </label>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono font-semibold text-[#ff8a00]">
                {seleccionadosMasivos.size} marcados
              </span>
            </div>
          </div>

          {faltanSueldos > 0 && (
            <div className="flex flex-wrap items-end gap-3">
              <Input label="Sueldo base común (USD)" inputMode="decimal" conservarFormato placeholder="Ej. 100,50"
                value={sueldoComun} onChange={(e) => setSueldoComun(e.target.value)} disabled={guardando} />
              <Button variant="outline" disabled={guardando || leerSueldoBase(sueldoComun) === null}
                onClick={() => setSueldosMasivos((actual) => ({
                  ...actual,
                  ...Object.fromEntries(pendientesSueldo.map((id) => [id, sueldoComun.trim()])),
                }))}>
                Aplicar a {faltanSueldos} {faltanSueldos === 1 ? 'pendiente' : 'pendientes'}
              </Button>
            </div>
          )}
          {/* Lista Buscable de Personal */}
          <div className="max-h-80 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
            {personalFiltradoMasivo.length === 0 ? (
              <div className="text-center py-8 text-slate-400">
                <UsersRound className="h-8 w-8 mx-auto text-slate-600 mb-2" />
                <p className="text-sm font-semibold">
                  {personalDisponibleParaNomina.length === 0
                    ? 'Todo el personal activo ya está agregado a este periodo.'
                    : 'No se encontraron integrantes que coincidan con la búsqueda.'}
                </p>
              </div>
            ) : (
              personalFiltradoMasivo.map((esc) => {
                const marcado = seleccionadosMasivos.has(esc.id);
                return (
                  <div
                    key={esc.id}
                    className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer select-none ${
                      marcado
                        ? 'border-[#ff8a00]/60 bg-[#ff8a00]/10 shadow-sm'
                        : 'border-slate-800/80 bg-[#161a22] hover:border-slate-700 hover:bg-[#1a1f29]'
                    }`}
                  >
                    <label className="flex items-center gap-3 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={() => toggleSeleccionUno(esc.id)}
                        className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-[#ff8a00] focus:ring-[#ff8a00] focus:ring-offset-0 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-100 truncate">
                          {nombreCompleto(esc)}
                        </p>
                        <p className="text-xs text-slate-400 font-mono flex items-center gap-2 flex-wrap">
                          <span>{esc.codigo || 'S/C'}</span>
                          <span>·</span>
                          <span>C.I. {esc.cedula || '—'}</span>
                          {esc.cargo && (
                            <>
                              <span>·</span>
                              <span className="text-slate-300">{esc.cargo}</span>
                            </>
                          )}
                        </p>
                      </div>
                    </label>
                    <div className="w-28 shrink-0">
                      <Input label="Base (USD)" aria-label={`Sueldo base de ${nombreCompleto(esc)}`}
                        inputMode="decimal" conservarFormato placeholder="0,00" disabled={!marcado || guardando}
                        error={marcado && Boolean(sueldosMasivos[esc.id]) && leerSueldoBase(sueldosMasivos[esc.id]) === null
                          ? 'Ingresa un monto válido.' : undefined}
                        value={sueldosMasivos[esc.id] ?? ''}
                        onChange={(e) => setSueldosMasivos((actual) => ({ ...actual, [esc.id]: e.target.value }))} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      {/* MODAL AGREGAR / EDITAR DETALLE */}
      <Modal
        open={modalDetalle}
        onClose={() => setModalDetalle(false)}
        title={editandoDetalle ? 'Editar Detalle de Nómina' : 'Agregar Integrante a la Nómina'}
        size="lg"
        footer={
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button onClick={guardarDetalle} loading={guardando} fullWidth className="sm:w-auto">
              {editandoDetalle ? 'Guardar Cambios' : 'Agregar a Nómina'}
            </Button>
            <Button variant="outline" onClick={() => setModalDetalle(false)} disabled={guardando} fullWidth className="sm:w-auto">
              Cancelar
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2">
          <Select
            label="¿Para quién es la nómina?"
            required
            value={formDetalle.escolta_id}
            disabled={periodoActivo?.estado === 'cerrado'}
            error={errores.escolta_id}
            help={!opcionesEscoltaDetalle.length
              ? escoltas.length ? 'Todo el personal disponible ya está incluido en este periodo.' : 'No hay personal disponible. Revisa el módulo Personal.'
              : undefined}
            onChange={(e) => {
              const selId = e.target.value;
              const esc = escoltasPorId[selId];
              setFormDetalle((d) => ({
                ...d,
                escolta_id: selId,
                bono_permanente: '',
                dias_trabajados: String(sugerirDias(selId) ?? ''),
                sueldo_base: Number(esc?.sueldo_base) > 0 ? String(esc.sueldo_base) : '',
              }));
            }}
            containerClassName="sm:col-span-2"
          >
            <option value="">Selecciona un integrante...</option>
            {opcionesEscoltaDetalle.map((esc) => (
              <option key={esc.id} value={esc.id}>{nombreCompleto(esc)} · {esc.codigo || 'S/C'}</option>
            ))}
          </Select>
          <Input
            label="¿Cuál es el sueldo base (USD)?"
            type="number"
            min="0"
            step="0.01"
            placeholder="0,00"
            className="focus:placeholder-transparent"
            value={formDetalle.sueldo_base}
            readOnly={!editandoDetalle && Number(escoltasPorId[formDetalle.escolta_id]?.sueldo_base) > 0}
            help={!editandoDetalle && Number(escoltasPorId[formDetalle.escolta_id]?.sueldo_base) > 0 ? 'Sueldo base de la ficha de Personal.' : undefined}
            onChange={(e) => setFormDetalle((d) => ({ ...d, sueldo_base: e.target.value }))}
          />
          <Input
            label="¿Qué monto se paga en bonos puntuales (USD)?"
            type="number"
            min="0"
            step="0.01"
            placeholder="0,00"
            className="focus:placeholder-transparent"
            value={formDetalle.bonos}
            onChange={(e) => setFormDetalle((d) => ({ ...d, bonos: e.target.value }))}
          />
          <Input label="¿Cuál es el bono permanente (USD)?" type="number" min="0" step="0.01"
            value={formDetalle.bono_permanente}
            onChange={(e) => setFormDetalle((d) => ({ ...d, bono_permanente: e.target.value }))} />
          {bonoAnterior > 0 && <Button variant="outline" size="sm" className="self-end"
            onClick={() => setFormDetalle((d) => ({ ...d, bono_permanente: String(bonoAnterior) }))}>
            Reutilizar bono anterior ({formatearMoneda(bonoAnterior)})
          </Button>}
          <Input
            label="¿Cuánto se paga por horas extras (USD)?"
            help="Ingresa el importe total de las horas extras en dólares."
            type="number"
            min="0"
            step="0.01"
            placeholder="0,00"
            className="focus:placeholder-transparent"
            value={formDetalle.horas_extras}
            onChange={(e) => setFormDetalle((d) => ({ ...d, horas_extras: e.target.value }))}
          />
          <Input
            label="¿Cuánto se deduce (USD)?"
            type="number"
            min="0"
            step="0.01"
            placeholder="0,00"
            className="focus:placeholder-transparent"
            value={formDetalle.descuentos}
            onChange={(e) => setFormDetalle((d) => ({ ...d, descuentos: e.target.value }))}
          />
          <Input
            label="¿Cuántos días trabajó?"
            type="number"
            min="0"
            max={diasSugeridos ?? 31}
            step="0.01"
            error={errores.dias_trabajados}
            help={diasSugeridos == null ? 'Verifica los días con el registro de asistencia.' : `${diasSugeridos} días del período sin permisos aprobados ni descanso programado.`}
            className="focus:placeholder-transparent"
            value={formDetalle.dias_trabajados}
            onChange={(e) => setFormDetalle((d) => ({ ...d, dias_trabajados: e.target.value }))}
          />
        </div>
        <div className="mt-4 flex items-center justify-between rounded-xl border border-brand-500/30 bg-brand-950/40 p-4">
          <div>
            <p className="text-sm font-semibold text-brand-100">Total Neto Calculado</p>
            <p className="text-xs text-brand-300">Base + bonos + extras − deducciones ($)</p>
          </div>
          <p className="text-2xl font-extrabold text-brand-300 font-mono">{formatearMoneda(totalNomina({ ...formDetalle, bonos: sumarBonos(formDetalle) }))}</p>
        </div>
      </Modal>

      {/* MODAL REGISTRAR PAGO */}
      <Modal
        open={modalPago}
        onClose={() => setModalPago(false)}
        title="Registrar Pago de Nómina"
        size="lg"
        description="Indica el monto entregado. Puedes registrar un abono o cubrir todo el saldo."
        footer={
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button onClick={guardarPago} loading={guardando} disabled={Boolean(errorPagos) || saldoSeleccionado?.saldo === 0} fullWidth className="sm:w-auto">
              Registrar Pago
            </Button>
            <Button variant="outline" onClick={() => setModalPago(false)} disabled={guardando} fullWidth className="sm:w-auto">
              Cancelar
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="¿Quién recibe el pago?"
              required
              value={formPago.escolta_id}
              error={errores.escolta_id}
              onChange={(e) => seleccionarPago(e.target.value, formPago.periodo_id)}
            >
              <option value="">Selecciona un trabajador...</option>
              {escoltas.map((esc) => (
                <option key={esc.id} value={esc.id}>{nombreCompleto(esc)} · C.I. {esc.cedula || '—'}</option>
              ))}
            </Select>
            <Select
              label="¿Qué período se paga?"
              required
              value={formPago.periodo_id}
              onChange={(e) => seleccionarPago(formPago.escolta_id, e.target.value)}
            >
              <option value="">Selecciona un período...</option>
              {periodos.map((per) => (
                <option key={per.id} value={per.id}>{per.nombre}</option>
              ))}
            </Select>
          </div>

          {saldoSeleccionado?.saldo === 0 && (
            <p role="status" className="text-sm text-amber-300">El neto ya está cubierto. Revisa los abonos existentes antes de continuar.</p>
          )}
          {saldoSeleccionado && (
            <dl className="grid grid-cols-3 gap-3 rounded-xl border border-slate-700 bg-slate-900/40 p-3 text-xs">
              <div><dt className="text-slate-400">Neto</dt><dd className="mt-1 font-semibold">{formatearMoneda(saldoSeleccionado.neto)}</dd></div>
              <div><dt className="text-slate-400">Abonos registrados</dt><dd className="mt-1 font-semibold">{formatearMoneda(saldoSeleccionado.abonado)}</dd></div>
              <div><dt className="text-slate-400">Saldo por registrar</dt><dd className="mt-1 font-bold text-brand-300">{formatearMoneda(saldoSeleccionado.saldo)}</dd></div>
            </dl>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="¿En qué moneda?"
              value={formPago.moneda}
              options={MONEDAS_PAGO}
              onChange={(e) => {
                const nuevaMoneda = e.target.value;
                setFormPago((p) => {
                  const t = Number(p.tasa) || tasaBcv || 0;
                  const usdActual = Number(p.monto) || 0;
                  const bsCalc = nuevaMoneda === 'BS' && t > 0 && usdActual > 0
                    ? String(Math.round(usdActual * t * 100) / 100)
                    : p.monto_bs;
                  return { ...p, moneda: nuevaMoneda, tasa: p.tasa || (t ? String(t) : ''), monto_bs: bsCalc };
                });
              }}
            />
            <Select
              label="¿Cómo se pagó?"
              value={formPago.metodo}
              options={METODOS_PAGO_COMPLETOS}
              onChange={(e) => setFormPago((p) => ({ ...p, metodo: e.target.value }))}
            />
          </div>

          {modalPago && formPago.escolta_id && tieneDatosPagoNomina(formPago.metodo) && (
            <DatosPagoNomina key={formPago.escolta_id + '/' + formPago.metodo}
              escoltaId={formPago.escolta_id} metodo={formPago.metodo} />
          )}
          {formPago.moneda === 'BS' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="¿Cuánto se pagó (Bs)?"
                type="number"
                min="0"
                step="0.01"
                required
                value={formPago.monto_bs}
                error={errores.monto_bs}
                onChange={(e) => {
                  const bsStr = e.target.value;
                  const bsNum = Number(bsStr) || 0;
                  const t = Number(formPago.tasa) || 0;
                  setFormPago((p) => ({
                    ...p,
                    monto_bs: bsStr,
                    monto: t > 0 && bsNum > 0 ? String(Math.round((bsNum / t) * 100) / 100) : '',
                  }));
                }}
              />
              <Input
                label="¿Qué tasa se aplicó?"
                type="number"
                min="0"
                step="0.0001"
                required
                value={formPago.tasa}
                error={errores.tasa}
                onChange={(e) => {
                  const tStr = e.target.value;
                  const t = Number(tStr) || 0;
                  const bsNum = Number(formPago.monto_bs) || 0;
                  setFormPago((p) => ({
                    ...p,
                    tasa: tStr,
                    monto: t > 0 && bsNum > 0 ? String(Math.round((bsNum / t) * 100) / 100) : '',
                  }));
                }}
              />
              <Input
                label="Equivalente (USD)"
                type="number"
                min="0"
                step="0.01"
                value={formPago.monto}
                error={errores.monto}
                readOnly
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Input
                  label="¿Cuánto se pagó (USD)?"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={formPago.monto}
                  error={errores.monto}
                  onChange={(e) => setFormPago((p) => ({ ...p, monto: e.target.value }))}
                />
                {tasaBcv > 0 && Number(formPago.monto) > 0 && (
                  <p className="mt-1 text-xs text-slate-400">
                    Apoyo informativo: ≈ {(Number(formPago.monto) * tasaBcv).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs. (BCV)
                  </p>
                )}
              </div>
              <Input
                label="¿Cuándo se pagó?"
                type="date"
                required
                value={formPago.fecha_pago}
                onChange={(e) => setFormPago((p) => ({ ...p, fecha_pago: e.target.value }))}
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {formPago.moneda === 'BS' && (
              <Input
                label="¿Cuándo se pagó?"
                type="date"
                required
                value={formPago.fecha_pago}
                onChange={(e) => setFormPago((p) => ({ ...p, fecha_pago: e.target.value }))}
              />
            )}
            <Select
              label="¿En qué estado queda?"
              abrirDebajo
              buscable={false}
              help="La nómina pasa a Pagado cuando los abonos confirmados cubren el neto."
              value={formPago.estado}
              options={OPCIONES_ESTADO_PAGO.filter(({ value }) => value !== 'anulado')}
              onChange={(e) => setFormPago((p) => ({ ...p, estado: e.target.value }))}
            />
            <Input
              label="¿Cuál es la referencia?"
              placeholder="Ej. Pago móvil Banesco 987654"
              value={formPago.referencia}
              onChange={(e) => setFormPago((p) => ({ ...p, referencia: e.target.value }))}
            />
          </div>
        </div>
      </Modal>

      {/* MODAL WHATSAPP PAGOS CON EMOJIS */}
      <Modal
        open={Boolean(mensajeWs)}
        onClose={() => setMensajeWs(null)}
        title={mensajeWs?.titulo || 'Mensaje para WhatsApp'}
        size="lg"
        footer={
          mensajeWs && (
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                leftIcon={Copy}
                onClick={() =>
                  navigator.clipboard
                    .writeText(mensajeWs.texto.trim())
                    .then(() => toast.success('Mensaje copiado al portapapeles'))
                    .catch(() => toast.error('No se pudo copiar el mensaje'))
                }
              >
                Copiar
              </Button>
              <Button
                variant="success"
                leftIcon={MessageCircle}
                disabled={!mensajeWs.texto.trim()}
                onClick={() => {
                  const tel = normalizarTelefonoWhatsApp(mensajeWs.telefono);
                  const base = tel ? `https://wa.me/${tel}?text=` : 'https://wa.me/?text=';
                  window.open(base + encodeURIComponent(mensajeWs.texto.trim()), '_blank', 'noopener,noreferrer');
                }}
              >
                Enviar por WhatsApp
              </Button>
            </div>
          )
        }
      >
        {mensajeWs && (
          <textarea
            aria-label="Mensaje de pagos para WhatsApp"
            rows={12}
            value={mensajeWs.texto}
            onChange={(e) => setMensajeWs((prev) => ({ ...prev, texto: e.target.value }))}
            className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm text-slate-100 focus:border-[#ff8a00] focus:outline-none"
          />
        )}
      </Modal>

      {/* DIÁLOGOS DE CONFIRMACIÓN */}
      <ConfirmDialog
        open={Boolean(abonosAConfirmar)}
        onClose={() => { if (!guardando) setAbonosAConfirmar(null); }}
        title="Confirmar abonos existentes"
        description={abonosAConfirmar ? 'Confirma solo si ya entregaste ' + formatearMoneda(abonosAConfirmar.total)
          + ' a ' + nombreCompleto(escoltasPorId[abonosAConfirmar.detalle.escolta_id]) + '. No se generará otro pago.' : ''}
        confirmLabel="Confirmar abonos"
        variant="success"
        loading={guardando}
        onConfirm={confirmarAbonosRegistrados}
      />
      <ConfirmDialog
        open={confirmarCierre}
        onClose={() => setConfirmarCierre(false)}
        title="¿Cerrar este periodo de nómina?"
        description={`Se cerrará "${periodoActivo?.nombre || ''}" y se marcará como listo para pagos. Asegúrate de que los conceptos estén completos.`}
        confirmLabel="Sí, cerrar periodo"
        onConfirm={cerrarPeriodo}
        loading={guardando}
        variant="success"
      />

    </div>
  );
}

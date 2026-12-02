import { catalogoEquipos, siguienteCodigoEquipo } from '../lib/equipos.js';
import { reportePersonal } from '../reportes/fuentesReportes.js';
import FotoConCarga from '../components/FotoConCarga.jsx';
import ReporteModulo from "../components/ReporteModulo.jsx";
import { useAccionRapida } from '../hooks/useAccionRapida.js';
import { useOutletContext } from 'react-router-dom';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import {
  ArchiveRestore,
  BadgeCheck,
  Building,
  Car,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  History,
  LoaderCircle,
  Filter,
  IdCard,
  LayoutGrid,
  List,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Printer,
  QrCode,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import DataTable from '../components/DataTable.jsx';
import BotonRestablecerModulo from '../components/BotonRestablecerModulo.jsx';
import DocumentosIdentidad from '../components/DocumentosIdentidad.jsx';
import DatosPagoPersonal from '../components/DatosPagoPersonal.jsx';
import CarnetPersonal from '../components/CarnetPersonal.jsx';
import MatrizEquipos from '../components/MatrizEquipos.jsx';
import IconoEquipo, { ICONO_DRON } from '../components/IconoEquipo.jsx';
import ModalMotivoCambio from '../components/ModalMotivoCambio.jsx';
import HistorialRotacionModal from '../components/HistorialRotacionModal.jsx';
import SelectorConCreacion from '../components/SelectorConCreacion.jsx';
import SelectorFotoPersonal from '../components/SelectorFotoPersonal.jsx';
import { subirFotoPersonal, useEstadoFotoPersonal } from '../lib/fotosPersonal.js';
import PapeleraModal from '../components/PapeleraModal.jsx';
import {
  SelectorBuscable,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Field,
  HelpTip,
  Input,
  Modal,
  Pagination,
  Select,
  Textarea,
  useToast,
} from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api, apiFetch } from '../lib/api.js';
import { actualizar, areaOperativa, categoriaEquipo, crear, eliminar, formatearFecha, formatearFechaHora, formatearMoneda, hoyISO, listar, nombreCompleto, obtenerOCrearDestino, TABLAS } from '../lib/data.js';
import { estadoLabel, estadoTone, OPCIONES_ESTADO_ESCOLTA } from '../lib/constants.js';

const EMOJIS_EQUIPO = ['🛡️', '🚓', '🚗', '👮', '📍', '🔍', '⭐', '🎯', '🚢', '🚁', ICONO_DRON];
const NOMBRES_ICONOS = { '🚢': 'Barco', '🚁': 'Helicóptero', [ICONO_DRON]: 'Dron' };

const FORM_VACIO = {
  codigo: '',
  nombres: '',
  apellidos: '',
  cedula: '',
  telefono: '',
  direccion: '',
  fecha_ingreso: '',
  grado_id: '',
  estado: 'activo',
  categoria: 'escolta', // 'escolta' (LANCERO) | 'seguridad' (KAIBIL) | 'chofer' (PACHACUTE)
  cargo: 'Personal Profesional de LANCERO',
  sueldo_base: '',
  area: 'Operaciones',
  turno: 'Diurno (08:00 - 20:00)',
  vigencia_carnet: '',
  notas: '',
  foto_url: '',
  foto_ci_url: '',
};

function AvatarPersonal({ ficha }) {
  const iniciales = nombreCompleto(ficha).split(' ').map((parte) => parte[0]).slice(0, 2).join('');
  return <FotoConCarga referencia={ficha.foto_url} claseImagen="object-cover"
    className="h-10 w-10 rounded-xl border border-slate-700 bg-slate-800 text-brand-400"
    alternativa={<span className="grid h-full w-full place-items-center bg-brand-400 text-xs font-bold text-black">{iniciales}</span>} />;
}

function FotoCedulaExpediente({ referencia, nombre }) {
  const { url: fotoCi, cargando } = useEstadoFotoPersonal(referencia);
  const [ampliada, setAmpliada] = useState(false);

  if (!referencia) return null;

  return (
    <div className="border-t border-slate-800 pt-5">
      <h4 className="text-xs font-bold uppercase tracking-wider text-[#ff8a00] mb-3 flex items-center gap-2">
        <IdCard className="h-4 w-4" /> Cédula de Identidad (Foto CI)
      </h4>
      <div className="rounded-xl border border-slate-800 bg-[#14171c] p-3 flex flex-col sm:flex-row items-center gap-4">
        {fotoCi ? (
          <>
            <button
              type="button"
              onClick={() => setAmpliada(true)}
              className="group relative overflow-hidden rounded-lg border border-slate-700 bg-black/40 transition hover:border-[#ff8a00]"
              title="Haz clic para ampliar la cédula"
            >
              <FotoConCarga referencia={fotoCi}
                alt={`Cédula de identidad de ${nombre}`} className="h-40 w-52 max-w-full" claseImagen="object-contain" />
              <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 group-hover:opacity-100 transition text-xs font-bold text-white gap-1">
                <Eye className="h-4 w-4" /> Ampliar
              </span>
            </button>
            <div className="text-xs text-slate-400 space-y-1">
              <p className="font-semibold text-slate-200">Documento de identidad cargado</p>
              <p>Haz clic sobre la imagen para verla en tamaño completo.</p>
            </div>
          </>
        ) : (
          cargando ? <span className="grid h-40 w-52 max-w-full place-items-center text-brand-400" role="status">
            <LoaderCircle className="h-6 w-6 motion-safe:animate-spin" aria-label="Cargando foto de cédula" />
          </span>
            : <p className="text-xs text-slate-400">No se pudo cargar la imagen de cédula.</p>
        )}
      </div>
      {ampliada && fotoCi && (
        <Modal open size="lg" title={`Cédula de identidad · ${nombre}`} onClose={() => setAmpliada(false)}>
          <img src={fotoCi} alt={`Cédula de ${nombre}`} className="w-full max-h-[75dvh] object-contain rounded-lg bg-black" />
        </Modal>
      )}
    </div>
  );
}

export default function Escoltas() {
  const telefono = useOutletContext()?.telefono === true;
  const { role, user } = useAuth();
  const toast = useToast();
  const puedeEditar = ['admin', 'supervisor'].includes(role);

  const [personal, setPersonal] = useState([]);
  const [papelera, setPapelera] = useState([]);
  const [grados, setGrados] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [categoriaActiva, setCategoriaActiva] = useState('todos');
  const [vista, setVista] = useState('lista'); // 'lista' | 'matriz'
  const [moviendoId, setMoviendoId] = useState(null);
  const [tabHoverId, setTabHoverId] = useState(null);
  const [destinos, setDestinos] = useState([]);
  const [nuevoDestino, setNuevoDestino] = useState(null);
  const [guardandoDestino, setGuardandoDestino] = useState(false);
  const [categoriasNuevas, setCategoriasNuevas] = useState([]);
  const [categoriaEditando, setCategoriaEditando] = useState(null);
  const [guardandoCategoria, setGuardandoCategoria] = useState(false);
  const [cambioPendiente, setCambioPendiente] = useState(null);
  const [historialRotacionAbierto, setHistorialRotacionAbierto] = useState(false);
  const [filtroGrado, setFiltroGrado] = useState('todos');
  const [filtroArea, setFiltroArea] = useState('todas');
  const [filtroVigencia, setFiltroVigencia] = useState('todas');
  const [cargosExtra, setCargosExtra] = useState([]);
  const [areasExtra, setAreasExtra] = useState([]);
  const [turnosExtra, setTurnosExtra] = useState([]);
  const categorias = useMemo(() => catalogoEquipos(categoriasNuevas), [categoriasNuevas]);

  const nombreDestinoEquipo = (equipo) => destinos.find(({ id }) => id === equipo?.destino?.id)?.nombre;
  const editarEquipo = (equipo) => {
    setNuevoDestino(null);
    setCategoriaEditando({
      id: equipo.id, nombre: equipo.label, emoji: equipo.emoji || '',
      tipoDestino: equipo.destino?.tipo || '', destinoId: equipo.destino?.id || '',
    });
  };

  const crearEquipo = (asignarFicha = false) => {
    setNuevoDestino(null);
    setCategoriaEditando({ id: '', nombre: '', emoji: '', tipoDestino: '', destinoId: '', asignarFicha });
  };

  const guardarDestinoEquipo = async () => {
    if (!nuevoDestino?.trim() || guardandoDestino || !categoriaEditando?.tipoDestino || role !== 'admin') return;
    setGuardandoDestino(true);
    try {
      const { destino, existente } = await obtenerOCrearDestino(destinos, nuevoDestino);
      setDestinos((actuales) => [...actuales.filter(({ id }) => id !== destino.id), destino]
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
      setCategoriaEditando((actual) => ({ ...actual, destinoId: destino.id }));
      setNuevoDestino(null);
      toast.success(existente ? 'Destino seleccionado' : 'Destino añadido al catálogo');
    } catch (error) {
      toast.error('No se pudo añadir el destino', error.message);
    } finally {
      setGuardandoDestino(false);
    }
  };

  const guardarEquipo = async () => {
    if (!categoriaEditando?.nombre.trim() || guardandoCategoria || guardandoDestino || nuevoDestino !== null || role !== 'admin') return;
    const { id, nombre, emoji, tipoDestino, destinoId, asignarFicha } = categoriaEditando;
    if (tipoDestino && !destinoId) return;
    setGuardandoCategoria(true);
    try {
      const ruta = '/escoltas/categorias' + (id ? '/' + encodeURIComponent(id) : '');
      const guardada = await apiFetch(ruta, {
        method: id ? 'PATCH' : 'POST',
        body: { nombre, emoji: emoji.trim(), destino: tipoDestino ? { tipo: tipoDestino, id: destinoId } : null },
      });
      setCategoriasNuevas((prev) => [...prev.filter((equipo) => equipo.id !== guardada.id), guardada]);
      if (asignarFicha) seleccionarEquipo(guardada);
      cerrarEditorEquipo();
      toast.success(id ? 'Equipo actualizado' : 'Equipo creado');
    } catch (error) {
      toast.error(error.message || 'No se pudo guardar el equipo.');
    } finally {
      setGuardandoCategoria(false);
    }
  };
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [pagina, setPagina] = useState(1);

  // Modales
  const [fechasVacaciones, setFechasVacaciones] = useState({ fecha_inicio: '', fecha_fin: '' });
  const [formulario, setFormulario] = useState(FORM_VACIO);
  const [archivoFoto, setArchivoFoto] = useState(null);
  const fotoSubida = useRef(null);
  const [archivoFotoCi, setArchivoFotoCi] = useState(null);
  const fotoCiSubida = useRef(null);
  const [modoAvanzado, setModoAvanzado] = useState(false);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [historialLaboral, setHistorialLaboral] = useState(null);
  async function abrirHistorialLaboral(persona) {
    setHistorialLaboral({ persona, filas: null });
    try {
      const filas = await listar('historial_laboral_escoltas', {
        filtros: { escolta_id: persona.id }, ordenarPor: 'created_at', ascendente: false,
      });
      setHistorialLaboral((actual) => actual?.persona.id === persona.id ? { persona, filas } : actual);
    } catch (error) {
      setHistorialLaboral((actual) => actual?.persona.id === persona.id ? { persona, filas: [], error: error.message } : actual);
    }
  }
  const [editando, setEditando] = useState(null);
  const [renovacion, setRenovacion] = useState(null);
  const [perfilFicha, setPerfilFicha] = useState(null);
  const [modalPapelera, setModalPapelera] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errores, setErrores] = useState({});
  const [confirmarEliminar, setConfirmarEliminar] = useState(null);
  const [mostrarDirectorioMobile, setMostrarDirectorioMobile] = useState(false);

  // Cargar datos exclusivamente desde Supabase
  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const hoy = hoyISO();
      const [resultadoEscoltas, resultadoGrados, resultadoCategorias, resultadoDestinos, resultadoPermisos] = await Promise.allSettled([
        listar(TABLAS.escoltas, { ordenarPor: 'nombres', ascendente: true }),
        listar(TABLAS.grados, { ordenarPor: 'nombre', ascendente: true }),
        apiFetch('/escoltas/categorias'),
        listar(TABLAS.clientes, { select: 'id,nombre', ordenarPor: 'nombre' }),
        listar(TABLAS.permisos, {
          select: 'escolta_id,tipos_permiso!inner(nombre)',
          filtros: [
            { column: 'estado', value: 'aprobado' },
            { column: 'tipos_permiso.nombre', value: 'Vacaciones' },
            { column: 'fecha_inicio', op: 'lte', value: hoy },
            { column: 'fecha_fin', op: 'gte', value: hoy },
          ],
        }),
      ]);

      if (resultadoEscoltas.status === 'rejected') {
        throw new Error(resultadoEscoltas.reason?.message || 'Error al conectar con la tabla escoltas');
      }

      const datos = resultadoEscoltas.value || [];
      const deVacaciones = new Set((resultadoPermisos.value || []).map(({ escolta_id }) => escolta_id));

      // Procesar y parsear metadatos operativos guardados en Supabase
      const procesados = datos.map((item) => {
        const notasTexto = String(item.notas || '');
        const cargoTag = notasTexto.match(/\[CARGO:([^\]]+)\]/)?.[1];
        const turnoTag = notasTexto.match(/\[TURNO:([^\]]+)\]/)?.[1];
        const vigencia = notasTexto.match(/\[VIGENCIA:(\d{4}-\d{2}-\d{2})\]/)?.[1] || '';
        const fotoCiUrl = notasTexto.match(/\[FOTO_CI:([^\]]+)\]/)?.[1] || '';

        const cat = categoriaEquipo(item);

        return {
          ...item,
          estadoBase: item.estado,
          vacacionesVigentes: deVacaciones.has(item.id),
          estado: item.estado === 'activo' && deVacaciones.has(item.id) ? 'vacaciones' : item.estado,
          categoria: cat,
          cargo: cargoTag || (cat === 'seguridad' ? 'Personal Profesional de KAIBIL' : cat === 'chofer' ? 'Personal Profesional de PACHACUTE' : 'Personal Profesional de LANCERO'),
          area: areaOperativa(notasTexto),
          turno: turnoTag || 'Diurno',
          vigencia_carnet: vigencia,
          foto_ci_url: fotoCiUrl,
        };
      });

      // Separar activos/bajas operativas de la papelera real
      // Solo es papelera si tiene el marcador explícito [PAPELERA:true] en notas
      const procesadosConPapelera = procesados.map((p) => ({
        ...p,
        enPapelera: (p.notas || '').includes('[PAPELERA:true]'),
      }));

      const activos = procesadosConPapelera.filter((p) => !p.enPapelera);
      const enPapelera = procesadosConPapelera.filter((p) => p.enPapelera);

      setPersonal(activos);
      setPapelera(enPapelera);

      if (resultadoCategorias.status === 'fulfilled' && Array.isArray(resultadoCategorias.value)) {
        setCategoriasNuevas(resultadoCategorias.value);
      }
      if (resultadoDestinos.status === 'fulfilled') setDestinos(resultadoDestinos.value);
      if (resultadoGrados.status === 'fulfilled') {
        setGrados(resultadoGrados.value || []);
      }
    } catch (err) {
      toast.error('No se pudo cargar la lista de personal', err.message);
    } finally {
      setCargando(false);
    }
  }, [toast]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useEffect(() => {
    let dia = hoyISO();
    const actualizarAlCambiarDia = () => {
      const actual = hoyISO();
      if (actual === dia) return;
      dia = actual;
      cargar();
    };
    const reloj = window.setInterval(actualizarAlCambiarDia, 60_000);
    document.addEventListener('visibilitychange', actualizarAlCambiarDia);
    return () => {
      window.clearInterval(reloj);
      document.removeEventListener('visibilitychange', actualizarAlCambiarDia);
    };
  }, [cargar]);

  useRealtimeRecarga(cargar, { tablas: ['escoltas', 'grados', 'profiles', 'clientes', 'ajustes_sistema', 'permisos', 'tipos_permiso'] });

  const gradosPorId = useMemo(
    () => Object.fromEntries(grados.map((g) => [g.id, g.nombre || g.descripcion || 'Sin grado'])),
    [grados],
  );

  // Conteo de personal por categoría
  const conteoPorCategoria = useMemo(() => {
    const conteo = { todos: personal.length, escolta: 0, seguridad: 0, chofer: 0 };
    personal.forEach((p) => {
      const cat = p.categoria || 'escolta';
      if (cat !== 'todos') conteo[cat] = (Object.hasOwn(conteo, cat) ? conteo[cat] : 0) + 1;
    });
    return conteo;
  }, [personal]);

  // Filtrado
  const opcionesCargos = useMemo(() => {
    const base = ['Escolta de Seguridad', 'Oficial de Seguridad', 'Chofer de Seguridad', 'Supervisor de Turno', 'Jefe de Grupo'];
    const dinamicos = personal.map((p) => p.cargo).filter(Boolean);
    return [...new Set([...base, ...dinamicos, ...cargosExtra])].sort((a, b) => a.localeCompare(b, 'es'));
  }, [personal, cargosExtra]);

  const opcionesAreas = useMemo(() => {
    const base = ['Sede Principal', 'Operaciones', 'Seguridad Ejecutiva'];
    const dinamicos = [...personal.map((p) => p.area), ...destinos.map((d) => d.nombre)].filter(Boolean);
    return [...new Set([...base, ...dinamicos, ...areasExtra])].sort((a, b) => a.localeCompare(b, 'es'));
  }, [personal, destinos, areasExtra]);

  const opcionesTurnos = useMemo(() => {
    const base = ['Diurno (08:00 - 20:00)', 'Nocturno (20:00 - 08:00)', '24x24', '21x7', 'Administrativo'];
    const dinamicos = personal.map((p) => p.turno).filter(Boolean);
    return [...new Set([...base, ...dinamicos, ...turnosExtra])].sort((a, b) => a.localeCompare(b, 'es'));
  }, [personal, turnosExtra]);

  const filtradosMatriz = useMemo(() => {
    const normalizar = (v) => String(v || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const texto = normalizar(busqueda.trim());
    const hoy = hoyISO();
    return personal.filter((p) => {
      const coincideEstado = filtroEstado === 'todos' || p.estado === filtroEstado;
      const coincideGrado = filtroGrado === 'todos' || String(p.grado_id || '') === String(filtroGrado);
      const coincideArea = filtroArea === 'todas' || (p.area || '') === filtroArea;
      const vig = p.notas?.match(/\[VIGENCIA:(\d{4}-\d{2}-\d{2})\]/)?.[1] || '';
      const coincideVigencia = filtroVigencia === 'todas'
        || (filtroVigencia === 'vigente' && Boolean(vig) && vig >= hoy)
        || (filtroVigencia === 'vencido' && Boolean(vig) && vig < hoy)
        || (filtroVigencia === 'sin_vigencia' && !vig);
      const coincideTexto =
        !texto ||
        [p.nombres, p.apellidos, p.codigo, p.cedula, p.telefono, p.cargo, p.area, p.direccion, gradosPorId[p.grado_id]].some((val) =>
          normalizar(val).includes(texto),
        );
      return coincideEstado && coincideGrado && coincideArea && coincideVigencia && coincideTexto;
    });
  }, [personal, filtroEstado, filtroGrado, filtroArea, filtroVigencia, busqueda, gradosPorId]);

  const filtrados = useMemo(() => {
    return filtradosMatriz.filter((p) => categoriaActiva === 'todos' || (p.categoria || 'escolta') === categoriaActiva);
  }, [filtradosMatriz, categoriaActiva]);

  const seleccionarTabCategoria = (id) => {
    setCategoriaActiva(id);
    setVista('lista');
  };

  const moverIntegranteDeEquipo = (escoltaId, nuevoGrupoId) => {
    if (!puedeEditar || !escoltaId || !nuevoGrupoId || nuevoGrupoId === 'todos') return;
    const ficha = personal.find((p) => p.id === escoltaId);
    if (!ficha) return;
    const grupoActual = ficha.categoria || 'escolta';
    if (grupoActual === nuevoGrupoId) return;

    const grupoOrigen = categorias.find((c) => c.id === grupoActual);
    const grupoDestino = categorias.find((c) => c.id === nuevoGrupoId);
    setCambioPendiente({
      escoltaId,
      nuevoGrupoId,
      ficha,
      origenLabel: grupoOrigen?.label || grupoActual.toUpperCase(),
      destinoLabel: grupoDestino?.label || nuevoGrupoId.toUpperCase(),
    });
  };

  const confirmarMovimientoEquipo = async ({ motivo, detalle, fecha_efectiva }) => {
    if (!cambioPendiente) return;
    const { escoltaId, nuevoGrupoId, ficha, origenLabel, destinoLabel } = cambioPendiente;
    const grado = ficha.grado_id ? gradosPorId[ficha.grado_id] : '';

    // Actualizar [CAT:...] y mantener [CARGO:...] sincronizado si tenía formato "<GRADO> · <UNIDAD>"
    let nuevasNotas = String(ficha.notas || '');
    if (/\[CAT:[^\]]+\]/.test(nuevasNotas)) {
      nuevasNotas = nuevasNotas.replace(/\[CAT:[^\]]+\]/, `[CAT:${nuevoGrupoId}]`);
    } else {
      nuevasNotas = `${nuevasNotas} [CAT:${nuevoGrupoId}]`.trim();
    }

    const nuevoCargo = grado ? `${grado} · ${destinoLabel}` : `Personal Profesional de ${destinoLabel}`;
    if (/\[CARGO:[^\]]+\]/.test(nuevasNotas)) {
      nuevasNotas = nuevasNotas.replace(/\[CARGO:[^\]]+\]/, `[CARGO:${nuevoCargo}]`);
    } else {
      nuevasNotas = `${nuevasNotas} [CARGO:${nuevoCargo}]`.trim();
    }

    const estadoPrevio = personal;
    setMoviendoId(escoltaId);
    setPersonal((prev) =>
      prev.map((p) =>
        p.id === escoltaId
          ? { ...p, categoria: nuevoGrupoId, cargo: nuevoCargo, notas: nuevasNotas }
          : p,
      ),
    );

    try {
      await actualizar(TABLAS.escoltas, escoltaId, { notas: nuevasNotas });
      await api.post('/escoltas/rotaciones', {
        escolta_id: escoltaId,
        escolta_nombre: nombreCompleto(ficha),
        codigo: ficha.codigo || '',
        cedula: ficha.cedula || '',
        tipo: 'cambio_grupo',
        grupo_origen: origenLabel,
        grupo_destino: destinoLabel,
        motivo,
        detalle,
        fecha_efectiva,
      });
      setCambioPendiente(null);
      toast.success('Integrante reasignado', `${nombreCompleto(ficha)} ahora pertenece a ${destinoLabel}.`);
    } catch (error) {
      setPersonal(estadoPrevio);
      toast.error('No se pudo mover de grupo', error.message);
    } finally {
      setMoviendoId(null);
    }
  };

  useEffect(() => {
    setPagina(1);
  }, [busqueda, categoriaActiva, filtroEstado]);

  const porPagina = 12;
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const visibles = filtrados.slice((pagina - 1) * porPagina, pagina * porPagina);

  const abrirNuevo = () => {
    setArchivoFoto(null);
    fotoSubida.current = null;
    setArchivoFotoCi(null);
    fotoCiSubida.current = null;
    setEditando(null);
    const equipo = categorias.find(({ id }) => id === categoriaActiva && id !== 'todos') || categorias[1];
    setFormulario({
      ...FORM_VACIO,
      codigo: siguienteCodigoEquipo(equipo, [...personal, ...papelera]),
      categoria: equipo.id,
    });
    setErrores({});
    setModoAvanzado(false);
    setFechasVacaciones({ fecha_inicio: '', fecha_fin: '' });
    setModalAbierto(true);
  };

  const agregarPersonal = useAccionRapida('agregar-personal', puedeEditar, cargando ? undefined : abrirNuevo);
  const crearGrupo = useAccionRapida('crear-grupo', role === 'admin', () => crearEquipo());
  const cerrarFormulario = () => {
    setModalAbierto(false);
    if (agregarPersonal.abierta) agregarPersonal.cerrar();
  };
  const cerrarEditorEquipo = () => {
    setCategoriaEditando(null);
    setNuevoDestino(null);
    if (crearGrupo.abierta) crearGrupo.cerrar();
  };

  const renovarCarnet = async () => {
    if (!puedeEditar || guardando || !renovacion?.fecha || renovacion.fecha < hoyISO()) return;
    setGuardando(true);
    try {
      const { ficha, fecha } = renovacion;
      const notas = ((ficha.notas || '').replace(/\[VIGENCIA:[^\]]+\]/g, '').trim() + ` [VIGENCIA:${fecha}]`).trim();
      await actualizar(TABLAS.escoltas, ficha.id, { notas });
      setPerfilFicha({ ...ficha, notas, vigencia_carnet: fecha });
      setRenovacion(null);
      await cargar();
      toast.success('Carnet renovado');
    } catch (error) {
      toast.error('No se pudo renovar el carnet', error.message);
    } finally {
      setGuardando(false);
    }
  };

  const abrirEdicion = (escolta) => {
    setArchivoFoto(null);
    fotoSubida.current = null;
    setArchivoFotoCi(null);
    fotoCiSubida.current = null;
    setEditando(escolta);
    setFormulario({
      codigo: escolta.codigo || '',
      nombres: escolta.nombres || '',
      apellidos: escolta.apellidos || '',
      cedula: escolta.cedula || '',
      telefono: escolta.telefono || '',
      direccion: escolta.direccion || '',
      fecha_ingreso: escolta.fecha_ingreso || '',
      grado_id: escolta.grado_id || '',
      categoria: escolta.categoria || 'escolta',
      cargo: escolta.cargo || 'Personal Profesional de LANCERO',
      sueldo_base: escolta.sueldo_base == null ? '' : String(escolta.sueldo_base),
      area: escolta.area || 'Operaciones',
      turno: escolta.turno || 'Diurno',
      vigencia_carnet: escolta.vigencia_carnet || '',
      estado: escolta.estado || 'activo',
      notas: (escolta.notas || '').replace(/\[(CAT|CARGO|AREA|TURNO|VIGENCIA|FOTO_CI):[^\]]+\]/g, '').trim(),
      foto_url: escolta.foto_url || '',
      foto_ci_url: escolta.foto_ci_url || '',
    });
    setErrores({});
    setModoAvanzado(false);
    setFechasVacaciones({ fecha_inicio: '', fecha_fin: '' });
    setModalAbierto(true);
  };

  const cambiarCampo = (campo, valor) => setFormulario((prev) => ({ ...prev, [campo]: valor }));
  const seleccionarEquipo = (equipo) => setFormulario((prev) => {
    if (prev.categoria === equipo.id) return prev;
    return {
      ...prev, categoria: equipo.id,
      ...(!editando && {
        codigo: siguienteCodigoEquipo(equipo, [...personal, ...papelera]),
        cargo: `Personal Profesional de ${equipo.label}`,
      }),
    };
  });

  const registrarVacaciones = formulario.estado === 'vacaciones' && !editando?.vacacionesVigentes;
  const guardar = async () => {
    if (role === 'admin' && formulario.sueldo_base !== ''
      && (!/^\d+(?:\.\d{1,2})?$/.test(formulario.sueldo_base) || Number(formulario.sueldo_base) <= 0 || Number(formulario.sueldo_base) > 1_000_000_000)) {
      toast.warning('Indica un sueldo base mayor que cero y con hasta dos decimales.');
      return;
    }
    if (guardando) return;
    const nuevosErrores = {};
    const nombreValido = /^[\p{L}\p{M} ]*\p{L}[\p{L}\p{M} ]*$/u;
    if (!nombreValido.test(formulario.nombres) || formulario.nombres.length > 120) nuevosErrores.nombres = 'Escribe hasta 120 letras y espacios.';
    if (!nombreValido.test(formulario.apellidos) || formulario.apellidos.length > 120) nuevosErrores.apellidos = 'Escribe hasta 120 letras y espacios.';
    if (!/^[0-9]{1,9}$/.test(formulario.cedula.trim())) nuevosErrores.cedula = 'Escribe hasta nueve dígitos.';

    const normalizarCedula = (cedula) => cedula?.trim().replace(/^0+(?=\d)/, '');
    const cedula = normalizarCedula(formulario.cedula);
    if ([...personal, ...papelera].some((ficha) =>
      ficha.id !== editando?.id && normalizarCedula(ficha.cedula) === cedula)) {
      nuevosErrores.cedula = 'Ya existe un integrante con esta cédula.';
    }
    if (registrarVacaciones) {
      if (!fechasVacaciones.fecha_inicio) nuevosErrores.vacacionesInicio = 'Indica el inicio de las vacaciones.';
      if (!fechasVacaciones.fecha_fin || fechasVacaciones.fecha_fin < fechasVacaciones.fecha_inicio) {
        nuevosErrores.vacacionesFin = 'Indica un fin igual o posterior al inicio.';
      }
    }

    if (formulario.vigencia_carnet && !/^\d{4}-\d{2}-\d{2}$/.test(formulario.vigencia_carnet)) {
      setModoAvanzado(true);
      nuevosErrores.vigencia_carnet = 'Indica una fecha de vigencia válida.';
    }
    if (!formulario.codigo.trim()) nuevosErrores.codigo = 'Asigna un código (ej. LAN-0001).';

    if (Object.keys(nuevosErrores).length) {
      setErrores(nuevosErrores);
      toast.warning('Revisa los campos obligatorios antes de continuar');
      return;
    }

    const notasLimpias = (formulario.notas || '').replace(/\[(CAT|CARGO|AREA|TURNO|VIGENCIA|FOTO_CI):[^\]]+\]/g, '').trim();
    const vigencia = formulario.vigencia_carnet ? ' [VIGENCIA:' + formulario.vigencia_carnet + ']' : '';

    const valores = {
      codigo: formulario.codigo.trim(),
      nombres: formulario.nombres.trim(),
      apellidos: formulario.apellidos.trim(),
      cedula,
      telefono: formulario.telefono.trim() || null,
      direccion: formulario.direccion.trim() || null,
      fecha_ingreso: formulario.fecha_ingreso || null,
      grado_id: formulario.grado_id || null,
      estado: formulario.estado === 'vacaciones' ? 'activo' : formulario.estado || 'activo',
      foto_url: formulario.foto_url.trim() || null,
      ...(role === 'admin' && formulario.sueldo_base !== '' ? { sueldo_base: Number(formulario.sueldo_base) } : {}),
      notas: '',
    };

    try {
      setGuardando(true);
      if (archivoFoto) {
        if (fotoSubida.current?.archivo !== archivoFoto) {
          fotoSubida.current = { archivo: archivoFoto, referencia: await subirFotoPersonal(archivoFoto, user?.id) };
        }
        valores.foto_url = fotoSubida.current.referencia;
      }
      let fotoCiRef = formulario.foto_ci_url.trim();
      if (archivoFotoCi) {
        if (fotoCiSubida.current?.archivo !== archivoFotoCi) {
          fotoCiSubida.current = { archivo: archivoFotoCi, referencia: await subirFotoPersonal(archivoFotoCi, user?.id) };
        }
        fotoCiRef = fotoCiSubida.current.referencia;
      }
      const fotoCiTag = fotoCiRef ? ' [FOTO_CI:' + fotoCiRef + ']' : '';
      valores.notas = `${notasLimpias} [CAT:${formulario.categoria}] [CARGO:${formulario.cargo}] [AREA:${formulario.area}] [TURNO:${formulario.turno}]${vigencia}${fotoCiTag}`.trim();

      const esNuevo = !editando;
      const guardado = editando
        ? await actualizar(TABLAS.escoltas, editando.id, valores)
        : await crear(TABLAS.escoltas, valores);
      const ficha = { ...formulario, ...guardado, foto_ci_url: fotoCiRef };
      if (registrarVacaciones) {
        try {
          await apiFetch(`/escoltas/${ficha.id}/vacaciones`, { method: 'POST', body: fechasVacaciones });
        } catch (error) {
          abrirEdicion(ficha);
          setFormulario((prev) => ({ ...prev, estado: 'vacaciones' }));
          setFechasVacaciones(fechasVacaciones);
          if (agregarPersonal.abierta) agregarPersonal.cerrar();
          toast.error('La ficha se guardó. Falta registrar las vacaciones.', error.message);
          await cargar();
          return;
        }
      }

      if (esNuevo) {
        if (agregarPersonal.abierta) agregarPersonal.cerrar();
        abrirEdicion(ficha);
        toast.success('Personal registrado');
      } else {
        cerrarFormulario();
        toast.success('Ficha actualizada');
      }

      await cargar();
    } catch (error) {
      toast.error('Error al guardar en la base de datos', error.message);
    } finally {
      setGuardando(false);
    }
  };

  // Enviar a la Papelera directamente en Supabase (con etiqueta explícita de papelera)
  const enviarAPapelera = async (registro) => {
    try {
      setGuardando(true);
      const notasActuales = (registro.notas || '').replace(/\[PAPELERA:[^\]]+\]/g, '').trim();
      const notasConPapelera = `${notasActuales} [PAPELERA:true]`.trim();

      await actualizar(TABLAS.escoltas, registro.id, {
        notas: notasConPapelera,
      });
      toast.success(
        'Movido a la papelera',
        `${nombreCompleto(registro)} fue enviado a la papelera. Su historial laboral se conserva.`,
      );
      setPerfilFicha(null);
      setConfirmarEliminar(null);
      await cargar();
    } catch (error) {
      toast.error('No se pudo mover a la papelera', error.message);
    } finally {
      setGuardando(false);
    }
  };

  // Restaurar desde la papelera directamente en Supabase
  const restaurarDePapelera = async (registro) => {
    try {
      setGuardando(true);
      const notasSinPapelera = (registro.notas || '').replace(/\[PAPELERA:[^\]]+\]/g, '').trim();

      await actualizar(TABLAS.escoltas, registro.id, {
        notas: notasSinPapelera,
      });
      toast.success('Registro restaurado', `${nombreCompleto(registro)} vuelve a estar disponible.`);
      await cargar();
    } catch (error) {
      toast.error('No se pudo restaurar el registro', error.message);
    } finally {
      setGuardando(false);
    }
  };

  // Vaciar papelera permanentemente mediante endpoint atómico que protege el historial
  const vaciarPapeleraDefinitivo = async () => {
    if (!puedeEditar) {
      toast.error('No autorizado', 'Solo administradores pueden vaciar la papelera.');
      return;
    }

    try {
      setGuardando(true);
      const res = await apiFetch('/escoltas/vaciar-papelera', { method: 'POST' });
      const { purgados = 0, protegidos = 0 } = res?.data || res || {};

      setModalPapelera(false);
      await cargar();

      if (protegidos > 0) {
        toast.warning(
          `${purgados} purgado(s), ${protegidos} protegido(s)`,
          'Los registros con asignaciones o recibos de nómina históricos se mantienen automáticamente para preservar la integridad.',
        );
      } else if (purgados > 0) {
        toast.success('Papelera vaciada con éxito', `${purgados} registro(s) eliminados definitivamente.`);
      } else {
        toast.info('No se eliminaron registros', 'La papelera está vacía o todos los registros tienen dependencias protegidas.');
      }
    } catch (error) {
      toast.error('Error al procesar el vaciado de papelera', error.message);
    } finally {
      setGuardando(false);
    }
  };

  const columnas = [
    {
      key: 'escolta',
      label: 'Personal / Integrante',
      primary: true,
      render: (fila) => (
        <div className="flex items-center gap-3">
          <AvatarPersonal ficha={fila} />
          <div className="min-w-0">
            <p className="truncate font-bold text-slate-100 flex items-center gap-2">
              {fila.grado_id && gradosPorId[fila.grado_id] && (
                <span className="shrink-0 rounded bg-[#ff8a00]/15 border border-[#ff8a00]/40 px-1.5 py-0.5 text-[10px] font-black text-[#ffd54a] font-mono">
                  {gradosPorId[fila.grado_id]}
                </span>
              )}
              <span className="truncate">{nombreCompleto(fila)}</span>
            </p>
            <p className="text-xs text-slate-400 font-mono">
              {fila.codigo || 'S/C'} · {fila.cargo || 'Personal Profesional'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'categoria',
      label: 'Clasificación',
      render: (fila) => {
        const cat = fila.categoria || 'escolta';
        const config = {
          escolta: { label: 'LANCERO', tone: 'naranja' },
          seguridad: { label: 'KAIBIL', tone: 'azul' },
          chofer: { label: 'PACHACUTE', tone: 'verde' },
        }[cat] || { label: categorias.find(({ id }) => id === cat)?.label || cat, tone: 'gris' };

        const nombreGuardado = categoriasNuevas.find(({ id }) => id === cat)?.label;
        return <Badge tone={config.tone}>{nombreGuardado || config.label}</Badge>;
      },
    },
    { key: 'cedula', label: 'Cédula', render: (fila) => fila.cedula || '—' },
    { key: 'direccion', label: 'Dirección', render: (fila) => <span className="line-clamp-1 max-w-[220px] text-xs text-slate-300" title={fila.direccion || ''}>{fila.direccion || '—'}</span>, mobile: false },
    { key: 'estado', label: 'Estado', render: (fila) => <Badge tone={estadoTone(fila.estado)}>{estadoLabel(fila.estado)}</Badge> },
  ];

  return (
    <div className="space-y-6">
      {/* Cabecera Principal con Identidad Corporativa */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff8a00] to-[#ffd54a] p-0.5 shadow-md">
              <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-[#14171c]">
                <ShieldCheck className="h-5 w-5 text-[#ff8a00]" />
              </div>
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
                Personal y Escoltas
              </h1>
              <p className="text-xs font-bold text-[#ff8a00] uppercase tracking-wider">
                LANCERO · KAIBIL · PACHACUTE
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
          <ReporteModulo archivo="personal" cargarAmbitos={reportePersonal} />
          <Button type="button" size="sm" variant="outline" leftIcon={History} onClick={() => setHistorialRotacionAbierto(true)}>
            Histórico de rotación
          </Button>
          <BotonRestablecerModulo
            modulo="personal"
            size="md"
            label="Restablecer"
            onRestablecido={cargar}
          />
          {/* Botón Papelera */}
          <Button
            variant="outline"
            size="md"
            leftIcon={Trash2}
            onClick={() => setModalPapelera(true)}
            className="relative"
          >
            Papelera
            {papelera.length > 0 && (
              <span className="ml-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-black border border-rose-500/40">
                {papelera.length}
              </span>
            )}
          </Button>

          {puedeEditar && (
            <Button size="md" variant="primary" leftIcon={UserPlus} onClick={abrirNuevo}>
              Registrar Personal
            </Button>
          )}
        </div>
      </header>


      {/* Vista resumida de acción rápida para teléfonos */}
      <div className={telefono ? 'space-y-3' : 'space-y-3 md:hidden'}>
        <div className="rounded-2xl border border-slate-800 bg-[#161a22] p-4 shadow-md space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#ff8a00]" />
              <span className="text-xs font-black uppercase text-slate-200">Personal Operativo</span>
            </div>
            <span className="text-xs font-mono font-bold text-slate-400">
              {personal.filter((persona) => persona.estado === 'activo').length} activos
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 text-xs">
              <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300">
                LANCERO: <strong className="text-white">{conteoPorCategoria.escolta || 0}</strong>
              </span>
              <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300">
                KAIBIL: <strong className="text-white">{conteoPorCategoria.seguridad || 0}</strong>
              </span>
              <span className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300">
                PACHACUTE: <strong className="text-white">{conteoPorCategoria.chofer || 0}</strong>
              </span>
            </div>
            {puedeEditar && (
              <Button size="sm" variant="primary" leftIcon={UserPlus} onClick={abrirNuevo}>
                Nuevo
              </Button>
            )}
          </div>
        </div>

        {/* Botón para desplegar directorio completo bajo demanda en teléfonos */}
        <button
          type="button"
          onClick={() => setMostrarDirectorioMobile((prev) => !prev)}
          className="w-full flex items-center justify-between p-3.5 rounded-xl border border-slate-800 bg-[#14171c] hover:bg-slate-800/80 text-xs font-bold text-slate-200 shadow-sm transition-all"
        >
          <span className="flex items-center gap-2">
            <UsersRound className="h-4 w-4 text-[#ff8a00]" />
            {mostrarDirectorioMobile ? 'Ocultar directorio de personal' : `Ver lista completa (${filtrados.length})`}
          </span>
          <span className="text-slate-400 font-mono text-xs">{mostrarDirectorioMobile ? '▲ Ocultar' : '▼ Expandir'}</span>
        </button>
      </div>

      {/* Contenedor completo: visible en desktop (md:block) o bajo demanda en móvil */}
      <div className={mostrarDirectorioMobile ? 'space-y-6 block' : (telefono ? 'hidden' : 'hidden md:block') + ' space-y-6'}>
        {/* Pestañas de Selección de Categoría */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl border border-slate-800 bg-[#0e1217]">
        {categorias.map((cat) => {
          const Icono = cat.icon;
          const activa = categoriaActiva === cat.id;
          const cantidad = conteoPorCategoria[cat.countKey] || 0;
          const esDropTab = tabHoverId === cat.id && cat.id !== 'todos';

          return (
            <button
              key={cat.id}
              onClick={() => seleccionarTabCategoria(cat.id)}
              onDragOver={(e) => {
                if (!puedeEditar || cat.id === 'todos') return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (tabHoverId !== cat.id) setTabHoverId(cat.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) {
                  setTabHoverId((actual) => (actual === cat.id ? null : actual));
                }
              }}
              onDrop={(e) => {
                if (!puedeEditar || cat.id === 'todos') return;
                e.preventDefault();
                const id = e.dataTransfer.getData('text/plain');
                setTabHoverId(null);
                if (id) moverIntegranteDeEquipo(id, cat.id);
              }}
              className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
                esDropTab
                  ? 'border-2 border-dashed border-[#ff8a00] bg-[#ff8a00]/20 text-white scale-105'
                  : activa
                    ? 'bg-gradient-to-r from-[#ff8a00] to-[#e67a00] text-black shadow-lg shadow-[#ff8a00]/20 font-black'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              {cat.emoji ? <span aria-hidden="true" className="inline-flex h-4 w-4 items-center justify-center text-base"><IconoEquipo emoji={cat.emoji} /></span>
                : <Icono className={`h-4 w-4 ${activa ? 'text-black' : 'text-[#ff8a00]'}`} aria-hidden="true" />}
              <span className="flex flex-col items-start gap-0.5 text-left">
                <span>{cat.label}</span>
                {nombreDestinoEquipo(cat) && <span className="text-[10px] opacity-80">{cat.destino.tipo === 'persona' ? 'Persona' : 'Lugar'} · {nombreDestinoEquipo(cat)}</span>}
              </span>
              <span
                className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                  activa ? 'bg-black/20 text-black' : 'bg-slate-800 text-slate-300 border border-slate-700'
                }`}
              >
                {cantidad}
              </span>
            </button>
          );
        })}

        {role === 'admin' && (
          <>
            <Button size="sm" variant="outline" leftIcon={Pencil} onClick={() => {
              const equipo = categorias.find(({ id }) => id === categoriaActiva && id !== 'todos') || categorias[1];
              editarEquipo(equipo);
            }}>Editar equipos</Button>
            <Button size="sm" variant="outline" leftIcon={Plus} onClick={() => crearEquipo()}>Añadir equipo</Button>
          </>
        )}
      </div>

      {/* Tarjeta de Lista o Matriz de Equipos con Filtros */}
      <Card
        title={
          vista === 'matriz'
            ? `Matriz de Equipos${categoriaActiva !== 'todos' ? ` · ${categorias.find((c) => c.id === categoriaActiva)?.label || ''}` : ''}`
            : `Listado: ${categorias.find((c) => c.id === categoriaActiva)?.label || 'Personal'}`
        }
        subtitle={
          vista === 'matriz'
            ? `${filtradosMatriz.length} integrantes distribuidos en ${categorias.length - 1} grupos`
            : `${filtrados.length} integrantes registrados en base de datos`
        }
        actions={
          <div className="inline-flex items-center rounded-xl border border-slate-700 bg-slate-900/90 p-0.5" role="group" aria-label="Modo de vista">
            <button
              type="button"
              onClick={() => setVista('lista')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                vista === 'lista'
                  ? 'bg-[#ff8a00] text-black shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Listado
            </button>
            <button
              type="button"
              onClick={() => setVista('matriz')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                vista === 'matriz'
                  ? 'bg-[#ff8a00] text-black shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Matriz
            </button>
          </div>
        }
      >
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value.toLocaleUpperCase("es"))}
              placeholder="Buscar nombre, grado, cédula…"
              className="block min-h-11 w-full rounded-xl border border-slate-700 bg-slate-900/80 pl-10 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#ff8a00] focus:outline-none focus:ring-2 focus:ring-[#ff8a00]/20"
            />
          </div>
          <SelectorBuscable nombre="estados operativos"
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value)}
            className="block min-h-11 w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-sm text-slate-100 focus:border-[#ff8a00] focus:outline-none"
          >
            <option value="todos">Todos los estados</option>
            {OPCIONES_ESTADO_ESCOLTA.map((opcion) => (
              <option key={opcion.value} value={opcion.value}>{opcion.label}</option>
            ))}
          </SelectorBuscable>
          <SelectorBuscable nombre="grados"
            value={filtroGrado}
            onChange={(e) => setFiltroGrado(e.target.value)}
            className="block min-h-11 w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-sm text-slate-100 focus:border-[#ff8a00] focus:outline-none"
          >
            <option value="todos">Todos los grados</option>
            {grados.map((g) => (
              <option key={g.id} value={g.id}>{g.nombre}</option>
            ))}
          </SelectorBuscable>
          <SelectorBuscable nombre="áreas o sedes"
            value={filtroArea}
            onChange={(e) => setFiltroArea(e.target.value)}
            className="block min-h-11 w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-sm text-slate-100 focus:border-[#ff8a00] focus:outline-none"
          >
            <option value="todas">Todas las áreas / sedes</option>
            {opcionesAreas.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </SelectorBuscable>
          <SelectorBuscable nombre="vigencia de carnet"
            value={filtroVigencia}
            onChange={(e) => setFiltroVigencia(e.target.value)}
            className="block min-h-11 w-full rounded-xl border border-slate-700 bg-slate-900/80 px-3 text-sm text-slate-100 focus:border-[#ff8a00] focus:outline-none"
          >
            <option value="todas">Vigencia: Todas</option>
            <option value="vigente">Carnet vigente</option>
            <option value="vencido">Carnet vencido</option>
            <option value="sin_vigencia">Sin vigencia registrada</option>
          </SelectorBuscable>
        </div>

        {vista === 'matriz' ? (
          <MatrizEquipos
            grupos={categorias}
            personal={filtradosMatriz}
            categoriaActiva={categoriaActiva}
            gradosPorId={gradosPorId}
            nombreDestinoEquipo={nombreDestinoEquipo}
            puedeEditar={puedeEditar}
            esAdmin={role === 'admin'}
            moviendoId={moviendoId}
            onMover={moverIntegranteDeEquipo}
            onVerFicha={(fila) => setPerfilFicha(fila)}
            onEditarFicha={(fila) => abrirEdicion(fila)}
            onEditarEquipo={(eq) => editarEquipo(eq)}
            onSeleccionarGrupo={(id) => setCategoriaActiva(id)}
          />
        ) : (
          <>
            <DataTable
              columns={columnas}
              data={visibles}
              loading={cargando && !personal.length}
              emptyTitle="No hay integrantes en esta sección"
              emptyDescription="Puedes cambiar de pestaña o registrar un nuevo integrante."
              emptyActionLabel={puedeEditar ? 'Registrar Personal' : undefined}
              onEmptyAction={puedeEditar ? abrirNuevo : undefined}
              emptyIcon={UsersRound}
              onRowClick={(fila) => setPerfilFicha(fila)}
              actions={(fila) => (
                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={IdCard}
                    onClick={() => setPerfilFicha(fila)}
                    title="Ver Carnet y Ficha Oficial"
                    className="whitespace-nowrap px-3 text-xs font-bold"
                  >
                    Carnet
                  </Button>
                  {puedeEditar && (
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={Pencil}
                      onClick={() => abrirEdicion(fila)}
                      title="Editar"
                    />
                  )}
                </div>
              )}
            />

            <div className="mt-4">
              <Pagination page={pagina} totalPages={totalPaginas} totalItems={filtrados.length} onChange={setPagina} />
            </div>
          </>
        )}
      </Card>
      </div>

      {/* Modal Ficha Técnica y Carnet Oficial */}
      <Modal open={Boolean(categoriaEditando)} title={categoriaEditando?.id ? 'Editar equipo' : 'Crear equipo'}
        onClose={() => { if (!guardandoCategoria && !guardandoDestino) cerrarEditorEquipo(); }}
        onBack={crearGrupo.abierta ? crearGrupo.volver : undefined} backDisabled={guardandoCategoria || guardandoDestino}
        footer={<Button onClick={guardarEquipo} loading={guardandoCategoria}
          disabled={nuevoDestino !== null || guardandoDestino || !categoriaEditando?.nombre.trim() || Boolean(categoriaEditando.tipoDestino && !categoriaEditando.destinoId)}>{categoriaEditando?.id ? 'Guardar cambios' : 'Crear equipo'}</Button>}>
        {categoriaEditando && (
          <div className="space-y-4">
            {categoriaEditando.id && <Select label="Equipo" value={categoriaEditando.id} disabled={guardandoCategoria || guardandoDestino} onChange={(e) => {
              const equipo = categorias.find(({ id }) => id === e.target.value);
              if (equipo) editarEquipo(equipo);
            }}>
              {categorias.filter(({ id }) => id !== 'todos').map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </Select>}
            <Input label="Nombre del equipo" maxLength={60} value={categoriaEditando.nombre} disabled={guardandoCategoria || guardandoDestino}
              onChange={(e) => setCategoriaEditando((prev) => ({ ...prev, nombre: e.target.value }))} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Select label="Asignado a" value={categoriaEditando.tipoDestino} disabled={guardandoCategoria || guardandoDestino}
                onChange={(e) => {
                  setNuevoDestino(null);
                  setCategoriaEditando((prev) => ({ ...prev, tipoDestino: e.target.value, destinoId: '' }));
                }}>
                <option value="">Sin destino</option>
                <option value="persona">Persona</option>
                <option value="lugar">Lugar</option>
              </Select>
              {categoriaEditando.tipoDestino && (
                <Select label={categoriaEditando.tipoDestino === 'persona' ? 'Persona' : 'Lugar'} required
                  value={categoriaEditando.destinoId} disabled={guardandoCategoria || guardandoDestino}
                  onChange={(e) => setCategoriaEditando((prev) => ({ ...prev, destinoId: e.target.value }))}>
                  <option value="">Selecciona un destino</option>
                  {destinos.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
                </Select>
              )}
            </div>
            {categoriaEditando.tipoDestino && (nuevoDestino === null ? (
              <Button size="sm" variant="outline" leftIcon={Plus} onClick={() => setNuevoDestino('')} disabled={guardandoCategoria}>
                {categoriaEditando.tipoDestino === 'persona' ? 'Añadir persona' : 'Añadir lugar'}
              </Button>
            ) : (
              <div className="space-y-2 rounded-lg border border-slate-700 p-3">
                <Input label={categoriaEditando.tipoDestino === 'persona' ? 'Nombre de la persona' : 'Nombre del lugar'}
                  value={nuevoDestino} maxLength={120} disabled={guardandoDestino} onChange={(e) => setNuevoDestino(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" loading={guardandoDestino} disabled={!nuevoDestino.trim()} onClick={guardarDestinoEquipo}>Guardar destino</Button>
                  <Button size="sm" variant="outline" disabled={guardandoDestino} onClick={() => setNuevoDestino(null)}>Cancelar alta</Button>
                </div>
              </div>
            ))}
            <Input label="Emoji" placeholder="Elige o pega un emoji" maxLength={32} conservarFormato
              value={categoriaEditando.emoji === ICONO_DRON ? 'Dron' : categoriaEditando.emoji}
              onFocus={(e) => { if (categoriaEditando.emoji === ICONO_DRON) e.target.select(); }}
              disabled={guardandoCategoria || guardandoDestino}
              onChange={(e) => setCategoriaEditando((prev) => ({ ...prev, emoji: e.target.value }))} />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Emojis sugeridos">
              {EMOJIS_EQUIPO.map((emoji) => (
                <Button key={emoji} size="sm" variant="outline" aria-label={NOMBRES_ICONOS[emoji] || `Usar emoji ${emoji}`}
                  aria-pressed={categoriaEditando.emoji === emoji} disabled={guardandoCategoria || guardandoDestino}
                  onClick={() => setCategoriaEditando((prev) => ({ ...prev, emoji }))}><IconoEquipo emoji={emoji} /></Button>
              ))}
              <Button size="sm" variant="outline" disabled={guardandoCategoria || !categoriaEditando.emoji}
                onClick={() => setCategoriaEditando((prev) => ({ ...prev, emoji: '' }))}>Usar icono original</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(perfilFicha)}
        onClose={() => setPerfilFicha(null)}
        title={perfilFicha ? `Expediente: ${nombreCompleto(perfilFicha)}` : ''}
        description={perfilFicha ? `Código ${perfilFicha.codigo} · ${perfilFicha.cargo || 'Personal de Seguridad'}` : ''}
        size="xl"
        footer={
          perfilFicha && (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between w-full">
              <div className="flex items-center gap-2">
                {puedeEditar && (
                  <Button
                    variant="danger"
                    size="sm"
                    leftIcon={Trash2}
                    onClick={() => {
                      setConfirmarEliminar(perfilFicha);
                    }}
                  >
                    Enviar a Papelera
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setPerfilFicha(null)}>
                  Cerrar
                </Button>
                {puedeEditar && (
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={Pencil}
                    onClick={() => {
                      const sel = perfilFicha;
                      setPerfilFicha(null);
                      abrirEdicion(sel);
                    }}
                  >
                    Editar Ficha
                  </Button>
                )}
              </div>
            </div>
          )
        }
      >
        {perfilFicha && (
          <div className="space-y-6">
            {/* Componente de Carnet Digital Integrado (Frente y Reverso sin hueco central, QR Real) */}
            <CarnetPersonal escolta={perfilFicha} grado={perfilFicha.cargo} />
            {puedeEditar && (
              <Button variant="outline" onClick={() => {
                setRenovacion({ ficha: perfilFicha, fecha: '' });
                setPerfilFicha(null);
              }}>Renovar carnet</Button>
            )}

            {/* Datos detallados de expediente */}
            <div className="border-t border-slate-800 pt-5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#ff8a00] mb-3 flex items-center gap-2">
                <FileText className="h-4 w-4" /> Expediente Operativo y Ubicación
              </h4>
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-800 bg-[#14171c] p-3">
                  <dt className="text-[11px] font-bold text-slate-400 uppercase">Grado / Jerarquía</dt>
                  <dd className="mt-1 text-sm font-semibold text-[#ffd54a]">
                    {perfilFicha.grado_id ? (gradosPorId[perfilFicha.grado_id] || 'No registrado') : 'No registrado'}
                  </dd>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#14171c] p-3">
                  <dt className="text-[11px] font-bold text-slate-400 uppercase">Cédula</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-100">{perfilFicha.cedula || 'No registrada'}</dd>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#14171c] p-3">
                  <dt className="text-[11px] font-bold text-slate-400 uppercase">Clasificación / Unidad</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-100">
                    {categorias.find((c) => c.id === perfilFicha.categoria)?.label || perfilFicha.categoria}
                  </dd>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#14171c] p-3 sm:col-span-2">
                  <dt className="text-[11px] font-bold text-slate-400 uppercase">Dirección de Residencia</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-100">{perfilFicha.direccion || 'No registrada'}</dd>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#14171c] p-3">
                  <dt className="text-[11px] font-bold text-slate-400 uppercase">Teléfono de Contacto</dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-100">{perfilFicha.telefono || 'No registrado'}</dd>
                </div>
              </dl>
              {((perfilFicha.notas || '').replace(/\[(CAT|CARGO|AREA|TURNO|VIGENCIA|FOTO_CI):[^\]]+\]/g, '').trim()) && (
                <div className="mt-3 rounded-xl border border-slate-800 bg-[#14171c] p-3 text-xs text-slate-300">
                  <span className="font-bold text-[#ffd54a] block mb-1">Notas y Acreditaciones:</span>
                  {(perfilFicha.notas || '').replace(/\[(CAT|CARGO|AREA|TURNO|VIGENCIA|FOTO_CI):[^\]]+\]/g, '').trim()}
                </div>
              )}
            </div>

            {/* Foto de Cédula de Identidad (CI) */}
            <FotoCedulaExpediente referencia={perfilFicha.foto_ci_url} nombre={nombreCompleto(perfilFicha)} />
          </div>
        )}
      </Modal>

      <Modal open={Boolean(renovacion)} title="Renovar carnet" onClose={() => {
        if (guardando) return;
        setPerfilFicha(renovacion?.ficha ?? null);
        setRenovacion(null);
      }} footer={renovacion && <Button onClick={renovarCarnet} loading={guardando}
        disabled={!renovacion.fecha || renovacion.fecha < hoyISO()}>Confirmar renovación</Button>}>
        {renovacion && <Input label="Nueva fecha de vencimiento" type="date" min={hoyISO()} required
          value={renovacion.fecha} disabled={guardando}
          onChange={(e) => setRenovacion((prev) => ({ ...prev, fecha: e.target.value }))} />}
      </Modal>

      {/* Modal Formulario Registro / Edición */}
      <Modal
        open={modalAbierto && !categoriaEditando}
        onClose={() => { if (!guardando) cerrarFormulario(); }}
        onBack={agregarPersonal.abierta ? agregarPersonal.volver : undefined}
        backDisabled={guardando}
        title={editando ? 'Editar Ficha de Personal' : 'Registrar Nuevo Integrante'}
        description="Completa la información del personal."
        size="lg"
        footer={
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button onClick={guardar} loading={guardando} fullWidth className="sm:w-auto">
              {editando ? 'Guardar Cambios' : 'Registrar Personal'}
            </Button>
            <Button variant="outline" onClick={cerrarFormulario} disabled={guardando} fullWidth className="sm:w-auto">
              Cancelar
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/* Selector de Categoría Principal */}
          <div className="sm:col-span-2 rounded-xl border border-[#ff8a00]/30 bg-[#ff8a00]/10 p-3">
            <label className="block text-xs font-bold text-[#ff8a00] uppercase mb-1.5">
              Clasificación / Equipo *
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {categorias.filter(({ id }) => id !== 'todos').map((opt) => (
                <button
                  type="button"
                  key={opt.id}
                  aria-pressed={formulario.categoria === opt.id}
                  onClick={() => seleccionarEquipo(opt)}
                  className={`py-2 px-3 rounded-xl text-xs font-black transition-all ${
                    formulario.categoria === opt.id
                      ? 'bg-[#ff8a00] text-black shadow-md'
                      : 'bg-slate-900 border border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {role === 'admin' && (
              <Button type="button" size="sm" variant="outline" className="mt-3" onClick={() => crearEquipo(true)}>
                Añadir equipo
              </Button>
            )}
          </div>

          <Input
            label="Nombres" formato="nombre" required value={formulario.nombres} error={errores.nombres}
            onChange={(e) => cambiarCampo('nombres', e.target.value)} placeholder="Ej. SIMÓN JOSÉ"
          />
          <Input
            label="Apellidos" formato="nombre" required value={formulario.apellidos} error={errores.apellidos}
            onChange={(e) => cambiarCampo('apellidos', e.target.value)} placeholder="Ej. BLANCO QUINTERO"
          />
          <Input
            label="Código Interno" maxLength={50} required value={formulario.codigo} error={errores.codigo}
            onChange={(e) => cambiarCampo('codigo', e.target.value)} placeholder="Ej. LAN-0001"
          />
          <Input
            label="Cédula de Identidad" formato="cedula" required value={formulario.cedula} error={errores.cedula}
            onChange={(e) => cambiarCampo('cedula', e.target.value)} placeholder="Ej. 20162798"
          />
          <Select
            label="Estado Operativo" value={formulario.estado}
            onChange={(e) => cambiarCampo('estado', e.target.value)}
            options={OPCIONES_ESTADO_ESCOLTA}
          />
          {editando?.vacacionesVigentes && (
            <p className="self-center text-sm">Vacaciones vigentes en Descansos y Permisos.</p>
          )}
          {registrarVacaciones && (
            <fieldset className="grid gap-3 rounded-xl border border-slate-700 p-3 sm:col-span-2 sm:grid-cols-2">
              <legend className="px-1 text-sm font-semibold">Período de vacaciones</legend>
              <Input label="Inicio de vacaciones" type="date" required value={fechasVacaciones.fecha_inicio}
                error={errores.vacacionesInicio} onChange={(e) => setFechasVacaciones((prev) => ({ ...prev, fecha_inicio: e.target.value }))} />
              <Input label="Fin de vacaciones" type="date" required value={fechasVacaciones.fecha_fin}
                min={fechasVacaciones.fecha_inicio || undefined} error={errores.vacacionesFin}
                onChange={(e) => setFechasVacaciones((prev) => ({ ...prev, fecha_fin: e.target.value }))} />
            </fieldset>
          )}
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <Button size="sm" variant={modoAvanzado ? 'outline' : 'primary'} aria-pressed={!modoAvanzado}
              onClick={() => setModoAvanzado(false)}>Simple</Button>
            <Button size="sm" variant={modoAvanzado ? 'primary' : 'outline'} aria-pressed={modoAvanzado}
              onClick={() => setModoAvanzado(true)}>Avanzado</Button>
          </div>
          <fieldset hidden={!modoAvanzado} className="sm:col-span-2">
            <legend className="mb-3 text-sm font-semibold">Datos operativos y de contacto</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectorConCreacion
                label="Grado / Jerarquía"
                value={formulario.grado_id}
                placeholder="Sin grado asignado"
                nuevoPlaceholder="Ej. SM/1ERA"
                options={grados.map((g) => ({ value: g.id, label: g.nombre }))}
                onChange={(e) => cambiarCampo('grado_id', e.target.value)}
                onCrear={async (nombreGrado) => {
                  const creado = await crear(TABLAS.grados, { nombre: nombreGrado.toLocaleUpperCase('es') });
                  setGrados((prev) => [...prev, creado]);
                  return creado.id;
                }}
              />
              <SelectorConCreacion
                label="Cargo / Función Específica"
                value={formulario.cargo}
                placeholder="Selecciona un cargo"
                nuevoPlaceholder="Ej. MY · LANCERO"
                options={opcionesCargos.map((c) => ({ value: c, label: c }))}
                onChange={(e) => cambiarCampo('cargo', e.target.value)}
                onCrear={(nuevo) => {
                  const limpio = nuevo.toLocaleUpperCase('es');
                  setCargosExtra((prev) => [...new Set([...prev, limpio])]);
                  return limpio;
                }}
              />
              {role === 'admin' && <Input label="Sueldo base (USD)" type="number" min="0.01" step="0.01"
                value={formulario.sueldo_base} onChange={(e) => setFormulario((actual) => ({ ...actual, sueldo_base: e.target.value }))} />}
              {editando && ['admin', 'supervisor', 'contador'].includes(role) && <Button type="button" variant="outline" leftIcon={History}
                onClick={() => abrirHistorialLaboral(editando)}>Historial salarial y de cargos</Button>}
              <SelectorConCreacion
                label="Área / Sede Asignada"
                value={formulario.area}
                placeholder="Selecciona un área o sede"
                nuevoPlaceholder="Ej. Sede Principal"
                options={opcionesAreas.map((a) => ({ value: a, label: a }))}
                onChange={(e) => cambiarCampo('area', e.target.value)}
                onCrear={(nuevo) => {
                  const limpio = nuevo.toLocaleUpperCase('es');
                  setAreasExtra((prev) => [...new Set([...prev, limpio])]);
                  return limpio;
                }}
              />
              <Input
                label="Teléfono Móvil" type="tel" value={formulario.telefono}
                onChange={(e) => cambiarCampo('telefono', e.target.value)} placeholder="Ej. 0414-1234567"
              />
              <SelectorConCreacion
                label="Turno Habitual"
                value={formulario.turno}
                placeholder="Selecciona un turno"
                nuevoPlaceholder="Ej. Diurno (08:00 - 20:00)"
                options={opcionesTurnos.map((t) => ({ value: t, label: t }))}
                onChange={(e) => cambiarCampo('turno', e.target.value)}
                onCrear={(nuevo) => {
                  setTurnosExtra((prev) => [...new Set([...prev, nuevo])]);
                  return nuevo;
                }}
              />
              <Input
                label="Fecha de Ingreso" type="date" alElegirFecha={(fecha) => cambiarCampo('fecha_ingreso', fecha)} value={formulario.fecha_ingreso}
                onChange={(e) => cambiarCampo('fecha_ingreso', e.target.value)}
              />
              <Input label="Vigencia del carnet" type="date" value={formulario.vigencia_carnet}
                error={errores.vigencia_carnet} onChange={(e) => cambiarCampo('vigencia_carnet', e.target.value)}
                help="Fecha de vencimiento que se verá en el carnet." />
              <Input
                label="Dirección de Residencia" value={formulario.direccion} containerClassName="sm:col-span-2"
                onChange={(e) => cambiarCampo('direccion', e.target.value)} placeholder="Ciudad, Urbanización o Sector"
              />
              <Textarea
                label="Notas Internas y Acreditaciones" maxLength={520} value={formulario.notas} containerClassName="sm:col-span-2"
                onChange={(e) => cambiarCampo('notas', e.target.value)}
                placeholder="Cursos tácticos, manejo defensivo, porte de arma, etc."
              />
            </div>
          </fieldset>
          {role === 'admin' && <div className="sm:col-span-2">
            {editando ? <DatosPagoPersonal key={editando.id} escoltaId={editando.id} />
              : <p className="text-sm text-slate-400">Guarda la ficha para añadir los datos de pago del integrante.</p>}
          </div>}
          <section aria-label="Fotos y documentos" className="space-y-3 sm:col-span-2">
            <h3 className="text-sm font-semibold">Fotos y documentos</h3>
            <SelectorFotoPersonal
              label="Foto del personal"
              referencia={formulario.foto_url} archivo={archivoFoto} disabled={guardando}
              onSeleccionar={setArchivoFoto} onError={(mensaje) => toast.error(mensaje)}
            />
            <SelectorFotoPersonal
              label="Foto de Cédula (CI)"
              previewClassName="h-24 w-36 rounded-xl object-contain bg-slate-950 border border-slate-700"
              referencia={formulario.foto_ci_url} archivo={archivoFotoCi} disabled={guardando}
              onSeleccionar={setArchivoFotoCi} onError={(mensaje) => toast.error(mensaje)}
            />
            {editando
              ? <DocumentosIdentidad key={editando.id} ficha={editando} puedeCrearCategoria={role === 'admin'} />
              : <Button variant="outline" size="sm" leftIcon={FileText} loading={guardando}
                onClick={guardar}>Registrar y cargar documentos</Button>}
          </section>
        </div>
      </Modal>

      {/* Modal Papelera Universal conectada a Supabase */}
      <PapeleraModal
        abierto={modalPapelera}
        alCerrar={() => setModalPapelera(false)}
        titulo="Papelera de Personal y Escoltas"
        tipo="personal"
        registros={papelera}
        alRestaurar={restaurarDePapelera}
        alVaciar={vaciarPapeleraDefinitivo}
        cargando={guardando}
      />

      {/* Diálogo de Confirmación para mover a Papelera */}
      <ConfirmDialog
        open={Boolean(confirmarEliminar)}
        onClose={() => setConfirmarEliminar(null)}
        title="¿Enviar a la papelera?"
        description={
          confirmarEliminar
            ? `Se moverá la ficha de ${nombreCompleto(confirmarEliminar)} a la papelera. Podrás restaurarla en cualquier momento.`
            : ''
        }
        confirmLabel="Sí, mover a papelera"
        onConfirm={() => enviarAPapelera(confirmarEliminar)}
        loading={guardando}
      />

      <ModalMotivoCambio
        open={Boolean(cambioPendiente)}
        personaNombre={cambioPendiente ? nombreCompleto(cambioPendiente.ficha) : ''}
        origenLabel={cambioPendiente?.origenLabel}
        destinoLabel={cambioPendiente?.destinoLabel}
        titulo="Motivo del cambio de grupo de personal"
        cargando={Boolean(moviendoId)}
        onClose={() => setCambioPendiente(null)}
        onConfirm={confirmarMovimientoEquipo}
      />

      {historialLaboral && <Modal open title="Historial salarial y de cargos" description={nombreCompleto(historialLaboral.persona)}
        onClose={() => setHistorialLaboral(null)} size="lg">
        {historialLaboral.error ? <p role="alert">{historialLaboral.error}</p> : historialLaboral.filas == null
          ? <p role="status">Cargando historial…</p> : historialLaboral.filas.length === 0
            ? <p className="text-sm text-slate-400">Aún no hay cambios en el historial.</p>
            : <ul className="space-y-2">
              {historialLaboral.filas.map((fila) => (
                <li key={fila.id} className="rounded-xl border border-slate-700 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <strong>{fila.tipo === 'sueldo' ? 'Sueldo base' : 'Cargo'}</strong>
                    <span className="text-xs text-slate-400">{formatearFechaHora(fila.created_at)}</span>
                  </div>
                  <p className="mt-2 text-sm">{[fila.anterior, fila.nuevo].map((valor) =>
                    valor == null ? 'Sin registrar' : fila.tipo === 'sueldo' ? formatearMoneda(Number(valor)) : valor).join(' → ')}</p>
                </li>
              ))}
            </ul>}
      </Modal>}
      <HistorialRotacionModal
        open={historialRotacionAbierto}
        onClose={() => setHistorialRotacionAbierto(false)}
      />
    </div>
  );
}

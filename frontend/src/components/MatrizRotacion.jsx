import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import ReporteModulo from './ReporteModulo.jsx';
import IconoEquipo from './IconoEquipo.jsx';
import { definirAmbito } from '../reportes/catalogoReportes.ts';
import {
  ArrowLeft,
  ArrowRightLeft,
  CalendarRange,
  GripVertical,
  History,
  Plus,
  Save,
  Search,
  Settings2,
  Shield,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { api, apiFetch } from '../lib/api.js';
import { categoriaEquipo, listar, nombreCompleto, TABLAS } from '../lib/data.js';
import FotoConCarga from './FotoConCarga.jsx';
import ModalMotivoCambio from './ModalMotivoCambio.jsx';
import HistorialRotacionModal from './HistorialRotacionModal.jsx';
import { supabase } from '../lib/supabase.js';
import { calcularRotacion, CLAVE_ROTACION, finVigenciaRotacion, leerRotacion, limiteCicloRotacion, MAX_CICLO } from '../lib/rotacion.js';
import { SelectorBuscable, Button, Input, Select, useToast } from './ui.jsx';

const fechaLocal = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' }).format(new Date());
const planInicial = () => ({ trabajo: 21, descanso: 7, inicio: fechaLocal(), fin: '', grupos: [], minimos: {} });

const EQUIPOS_BASE = [
  { id: 'escolta', label: 'LANCERO' },
  { id: 'seguridad', label: 'KAIBIL' },
  { id: 'chofer', label: 'PACHACUTE' },
];

function normalizar(texto) {
  return String(texto || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}

function construirGruposDesdePersonal(equiposPersonal, activos, turnos, trabajo = 21, descanso = 7) {
  const mapaEquipos = new Map(equiposPersonal.map((c) => [c.id, c]));
  const catalogo = [
    ...EQUIPOS_BASE.map((b) => ({
      id: b.id,
      nombre: mapaEquipos.get(b.id)?.label || b.label,
      emoji: mapaEquipos.get(b.id)?.emoji || '',
    })),
    ...equiposPersonal
      .filter(({ id }) => !EQUIPOS_BASE.some((b) => b.id === id))
      .map((c) => ({ id: c.id, nombre: c.label, emoji: c.emoji || '' })),
  ];

  const turnoDefault = turnos[0]?.id || '';
  const cicloActual = Math.max(1, Number(trabajo || 21) + Number(descanso || 7));
  const descansoActual = Math.max(1, Number(descanso || 7));

  return catalogo.map((eq, idx) => ({
    id: crypto.randomUUID(),
    equipoId: eq.id,
    nombre: eq.nombre,
    emoji: eq.emoji,
    turno: turnoDefault,
    desfase: (idx * descansoActual) % cicloActual,
    miembros: activos.filter((p) => categoriaEquipo(p) === eq.id).map((p) => p.id),
  }));
}

function integrarEquiposPersonal(grupos, catalogo, sincronizar = false) {
  const vinculados = new Set();
  const parejas = grupos.map((grupo) => {
    const equipo = catalogo.find((item) => !vinculados.has(item.equipoId) && (
      grupo.equipoId ? grupo.equipoId === item.equipoId : normalizar(grupo.nombre) === normalizar(item.nombre)
    ));
    if (equipo) vinculados.add(equipo.equipoId);
    return { grupo, equipo };
  });
  const asignados = new Set(parejas.flatMap(({ grupo, equipo }) => !sincronizar || !equipo ? grupo.miembros : []));
  const existentes = parejas.map(({ grupo, equipo }) => equipo ? {
    ...grupo, equipoId: equipo.equipoId,
    ...(sincronizar && { nombre: equipo.nombre, emoji: equipo.emoji,
      miembros: equipo.miembros.filter((id) => !asignados.has(id)) }),
  } : grupo);
  return [...existentes, ...catalogo.filter(({ equipoId }) => !vinculados.has(equipoId)).map((equipo) => ({
    ...equipo, miembros: equipo.miembros.filter((id) => !asignados.has(id)),
  }))];
}

function MiniAvatar({ ficha }) {
  const iniciales = nombreCompleto(ficha)
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('');
  return <FotoConCarga referencia={ficha.foto_url} claseImagen="object-cover"
    className="h-9 w-9 rounded-lg border border-slate-700 bg-slate-800 text-brand-400"
    alternativa={<span className="grid h-full w-full place-items-center bg-[#ff8a00]/90 text-[11px] font-black text-black">{iniciales}</span>} />;
}

export default function MatrizRotacion({ acciones, alGuardar }) {
  const { role } = useAuth();
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const alTecla = (e) => {
      if (e.key === 'Escape') setAbierto(false);
    };
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', alTecla);
    return () => {
      document.body.style.overflow = overflowAnterior;
      window.removeEventListener('keydown', alTecla);
    };
  }, [abierto]);

  if (role !== 'admin') return acciones;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" leftIcon={CalendarRange} onClick={() => setAbierto(true)}>
          Matriz de rotación
        </Button>
        {acciones}
      </div>

      {abierto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Matriz de rotación"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4"
          onClick={() => setAbierto(false)}
        >
          <div
            className="flex flex-col w-full max-w-[96vw] xl:max-w-[1440px] max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2rem)] rounded-2xl border border-slate-700/80 bg-[#14171f] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera del Modal con Volver atrás y X */}
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-[#11141b] px-4 py-3.5 sm:px-6 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={ArrowLeft}
                  onClick={() => setAbierto(false)}
                >
                  Volver atrás
                </Button>
                <div className="min-w-0">
                  <h2 className="truncate text-base sm:text-lg font-black text-white flex items-center gap-2">
                    <CalendarRange className="h-5 w-5 text-[#ff8a00] shrink-0" aria-hidden="true" />
                    Matriz de Rotación
                  </h2>
                  <p className="hidden sm:block text-xs text-slate-400">
                    Organiza los grupos arrastrando integrantes y controla el ciclo de trabajo, descanso y cobertura.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAbierto(false)}
                aria-label="Cerrar matriz de rotación"
                title="Cerrar"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 text-slate-300 hover:border-[#ff8a00] hover:text-white transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <EditorRotacion alGuardar={alGuardar} />
          </div>
        </div>
      )}
    </>
  );
}

function EditorRotacion({ alGuardar }) {
  const toast = useToast();
  const contenido = useRef(null);
  const grupoNuevo = useRef(null);
  const [grupoParaEditar, setGrupoParaEditar] = useState(null);
  const [sincronizando, setSincronizando] = useState(false);
  const [vistaEditor, setVistaEditor] = useState('configuracion');
  const [plan, setPlan] = useState(planInicial);
  const [registro, setRegistro] = useState(null);
  const [guardada, setGuardada] = useState(() => leerRotacion(null));
  const [personal, setPersonal] = useState([]);
  const [grados, setGrados] = useState([]);
  const [turnos, setTurnos] = useState([]);
  const [consultaPermisos, setConsultaPermisos] = useState(null);
  const [estado, setEstado] = useState('cargando');

  // Estados interactivos de la Matriz (estilo Personal)
  const [arrastrandoId, setArrastrandoId] = useState(null);
  const [destinoHover, setDestinoHover] = useState(null);
  const [busquedaGlobal, setBusquedaGlobal] = useState('');
  const [filtroGrupo, setFiltroGrupo] = useState('');
  const [busquedaPorGrupo, setBusquedaPorGrupo] = useState({});
  const [configAbierta, setConfigAbierta] = useState({});

  useEffect(() => {
    if (!grupoParaEditar || !grupoNuevo.current) return;
    grupoNuevo.current.scrollIntoView({ block: 'start' });
    grupoNuevo.current.querySelector('input')?.focus({ preventScroll: true });
    setGrupoParaEditar(null);
  }, [grupoParaEditar]);

  useEffect(() => {
    let vigente = true;
    Promise.allSettled([
      listar('ajustes_sistema', { select: 'id,valor,updated_at', filtros: { clave: CLAVE_ROTACION } }),
      listar(TABLAS.escoltas, { select: 'id,codigo,nombres,apellidos,cedula,grado_id,estado,foto_url,notas', ordenarPor: 'nombres' }),
      listar(TABLAS.turnos, { select: 'id,nombre', ordenarPor: 'nombre' }),
      listar(TABLAS.grados, { select: 'id,nombre', ordenarPor: 'nombre' }),
      apiFetch('/escoltas/categorias'),
    ]).then(([resPlan, resPers, resTurnos, resGrados, resCats]) => {
      if (!vigente) return;
      if (resPers.status === 'rejected' || resTurnos.status === 'rejected') {
        setEstado('error');
        return;
      }
      const personasLimpias = (resPers.value || []).filter((p) => !String(p.notas || '').includes('[PAPELERA:true]'));
      const turnosLista = resTurnos.value || [];
      const catsLista = resCats.status === 'fulfilled' && Array.isArray(resCats.value) ? resCats.value : [];
      const activosIniciales = personasLimpias.filter(({ estado: est }) => est === 'activo');

      const filas = resPlan.status === 'fulfilled' ? resPlan.value : [];
      if (filas[0]) {
        const guardado = leerRotacion(filas[0].valor);
        setGuardada(guardado);
        const planCargado = guardado.borrador || guardado.activa || planInicial();
        const equipos = construirGruposDesdePersonal(catsLista, activosIniciales, turnosLista, planCargado.trabajo, planCargado.descanso);
        setPlan({ ...planCargado, grupos: integrarEquiposPersonal(planCargado.grupos || [], equipos) });
        setRegistro(filas[0]);
      } else {
        const base = planInicial();
        base.grupos = construirGruposDesdePersonal(catsLista, activosIniciales, turnosLista, base.trabajo, base.descanso);
        setPlan(base);
      }

      setPersonal(personasLimpias);
      setTurnos(turnosLista);
      setGrados(resGrados.status === 'fulfilled' ? (resGrados.value || []) : []);
      setEstado('listo');
    }).catch(() => { if (vigente) setEstado('error'); });
    return () => { vigente = false; };
  }, []);

  const inicio = plan.inicio;
  const longitud = Number(plan.trabajo) + Number(plan.descanso);
  const finMaximo = limiteCicloRotacion(plan);
  const fin = finVigenciaRotacion(plan);
  const rango = fin ? inicio + '/' + fin : null;
  const [reintentoPermisos, setReintentoPermisos] = useState(0);

  useEffect(() => {
    if (estado === 'cargando' || estado === 'error' || !rango || estado === 'guardando') return;
    const consulta = new AbortController();
    const cargarPermisos = async () => {
      const filas = [];
      const tamano = 500;
      try {
        for (let desde = 0; ; desde += tamano) {
          const { data, error } = await supabase.from(TABLAS.permisos)
            .select('escolta_id,fecha_inicio,fecha_fin,estado').eq('estado', 'aprobado')
            .lte('fecha_inicio', fin).gte('fecha_fin', inicio).order('id').range(desde, desde + tamano - 1)
            .abortSignal(consulta.signal);
          if (consulta.signal.aborted) return;
          if (error) throw error;
          filas.push(...data);
          if (data.length < tamano) break;
        }
        setConsultaPermisos({ rango, filas });
      } catch {
        if (!consulta.signal.aborted) setConsultaPermisos({ rango, error: true });
      }
    };
    const temporizador = setTimeout(cargarPermisos, 180);
    return () => { clearTimeout(temporizador); consulta.abort(); };
  }, [estado, fin, inicio, rango, reintentoPermisos]);
  useRealtimeRecarga(() => setReintentoPermisos((valor) => valor + 1), {
    tablas: ['permisos'], enabled: Boolean(rango),
  });
  const permisosDelRango = consultaPermisos?.rango === rango ? consultaPermisos : null;
  const permisosListos = Boolean(permisosDelRango?.filas);

  const gradosPorId = useMemo(
    () => Object.fromEntries(grados.map((g) => [g.id, g.nombre])),
    [grados],
  );

  const activos = useMemo(
    () => personal.filter(({ estado: estadoPersona }) => estadoPersona === 'activo'),
    [personal],
  );

  const grupos = plan.grupos;
  const minimos = useMemo(() => ({
    ...Object.fromEntries(plan.grupos.filter((g) => g.turno && g.miembros.length).map((g) => [g.turno, 1])),
    ...plan.minimos,
  }), [plan.grupos, plan.minimos]);
  const dias = useMemo(() => calcularRotacion({ ...plan, minimos }, personal, permisosDelRango?.filas || []), [plan, minimos, personal, permisosDelRango]);
  const diasConFaltantes = dias.filter(({ turnos: cobertura }) => cobertura.some((t) => t.presentes < t.minimo));
  const turnoValido = grupos.every((g) => !g.miembros.length || turnos.some((t) => t.id === g.turno));
  const minimosValidos = turnos.every(({ id }) => Number.isInteger(Number(minimos[id] ?? 0))
    && Number(minimos[id] ?? 0) >= 0 && Number(minimos[id] ?? 0) <= 999);
  const desfasesValidos = grupos.every((g) => Number.isInteger(Number(g.desfase)) && Number(g.desfase) >= 0 && Number(g.desfase) < longitud);
  const turnosSinMinimo = turnos.filter(({ id }) => grupos.some((g) => g.turno === id && g.miembros.length)
    && !(Number(minimos[id]) > 0));
  const aviso = rango && !permisosListos ? (permisosDelRango?.error ? 'No se pudo consultar los permisos del ciclo.' : 'Consultando permisos del ciclo…')
    : !plan.fin ? 'Indica la fecha final para activar la rotación.'
    : !dias.length ? `Revisa las fechas. El fin debe estar dentro del ciclo, que admite hasta ${MAX_CICLO} días.`
    : !grupos.some((g) => g.miembros.some((id) => activos.some((p) => p.id === id))) ? 'Agrega un grupo y asígnale personal activo.'
    : !turnoValido ? 'Selecciona el turno de cada grupo con integrantes.'
    : !desfasesValidos ? 'El inicio de descanso debe estar dentro del ciclo.'
    : !minimosValidos ? 'El mínimo de cada turno debe ser un número entero entre 0 y 999.'
    : turnosSinMinimo.length ? `Indica un mínimo de al menos 1 en: ${turnosSinMinimo.map(({ nombre }) => nombre).join(', ')}.`
    : diasConFaltantes.length ? `Ajusta los grupos o escalona sus descansos. Faltan escoltas en ${diasConFaltantes.length} días del ciclo.` : '';

  const cambiar = (campo, valor) => setPlan((actual) => ({ ...actual, [campo]: valor }));
  const editarGrupo = (id, cambio) => setPlan((actual) => ({
    ...actual, grupos: actual.grupos.map((g) => g.id === id ? { ...g, ...cambio } : g),
  }));
  const [rotacionPendiente, setRotacionPendiente] = useState(null);
  const [guardandoMotivo, setGuardandoMotivo] = useState(false);
  const [historialAbierto, setHistorialAbierto] = useState(false);

  const mover = (personaId, destino) => {
    const persona = activos.find(({ id }) => id === personaId);
    if (!persona) return;
    const grupoOrigen = plan.grupos.find((g) => g.miembros.includes(personaId));
    const grupoDestino = plan.grupos.find((g) => g.id === destino);
    if ((grupoOrigen?.id || '') === (destino || '')) return;
    setRotacionPendiente({
      persona,
      destino,
      origenLabel: grupoOrigen?.nombre || 'Sin grupo de rotación',
      destinoLabel: grupoDestino?.nombre || 'Sin grupo de rotación',
    });
  };

  const confirmarRotacion = async ({ motivo, detalle, fecha_efectiva }) => {
    if (!rotacionPendiente) return;
    const { persona, destino, origenLabel, destinoLabel } = rotacionPendiente;
    setGuardandoMotivo(true);
    try {
      await api.post('/escoltas/rotaciones', {
        escolta_id: persona.id,
        escolta_nombre: nombreCompleto(persona),
        codigo: persona.codigo || '',
        cedula: persona.cedula || '',
        tipo: 'rotacion_turno',
        grupo_origen: origenLabel,
        grupo_destino: destinoLabel,
        motivo,
        detalle,
        fecha_efectiva,
      });
      setPlan((actual) => ({
        ...actual,
        grupos: actual.grupos.map((g) => ({
          ...g,
          miembros: [...g.miembros.filter((id) => id !== persona.id), ...(g.id === destino ? [persona.id] : [])],
        })),
      }));
      setRotacionPendiente(null);
      toast.success('Rotación registrada', `${nombreCompleto(persona)} asignado a ${destinoLabel}.`);
    } catch (error) {
      toast.error('No se pudo registrar el motivo de rotación', error.message);
    } finally {
      setGuardandoMotivo(false);
    }
  };

  const importarGruposDesdePersonal = async () => {
    if (sincronizando) return;
    setSincronizando(true);
    try {
      const [equipos, fichas] = await Promise.all([
        apiFetch('/escoltas/categorias'),
        listar(TABLAS.escoltas, { select: 'id,codigo,nombres,apellidos,cedula,grado_id,estado,foto_url,notas', ordenarPor: 'nombres' }),
      ]);
      const personas = fichas.filter((p) => !String(p.notas || '').includes('[PAPELERA:true]'));
      setPersonal(personas);
      setPlan((actual) => ({
        ...actual,
        grupos: integrarEquiposPersonal(actual.grupos,
          construirGruposDesdePersonal(equipos, personas.filter(({ estado }) => estado === 'activo'),
            turnos, actual.trabajo, actual.descanso), true),
      }));
      toast.success('Equipos e integrantes actualizados desde Personal');
    } catch (error) {
      toast.error('No se pudieron actualizar los equipos', error.message);
    } finally {
      setSincronizando(false);
    }
  };

  const guardar = async (comoBorrador = false) => {
    if (estado !== 'listo' || sincronizando || (!comoBorrador && aviso)) return;
    setEstado('guardando');
    try {
      const tabla = supabase.from('ajustes_sistema');
      const propuesta = { ...plan, minimos, ...(comoBorrador ? {} : { fin }) };
      const siguiente = comoBorrador
        ? { activa: guardada.activa, borrador: propuesta }
        : { activa: propuesta, borrador: null };
      const valor = JSON.stringify({ version: 2, ...siguiente });
      const consulta = registro
        ? tabla.update({ valor }).eq('id', registro.id).eq('updated_at', registro.updated_at)
        : tabla.insert({ clave: CLAVE_ROTACION, valor, categoria: 'operaciones', publico: false, editable: false });
      const { data, error } = await consulta.select('id,updated_at').maybeSingle();
      if (error) throw error;
      if (!data) throw Error('El plan cambió en otra sesión. Vuelve a abrir la matriz.');
      setRegistro(data);
      setGuardada(siguiente);
      if (!comoBorrador) alGuardar?.(siguiente.activa);
      toast.success(comoBorrador ? 'Borrador guardado' : 'Rotación activada');
    } catch (error) {
      toast.error('No se pudo guardar la rotación', error.code === '23505'
        ? 'El plan ya fue creado en otra sesión. Vuelve a abrir la matriz.' : error.message);
    } finally {
      setEstado('listo');
    }
  };

  const cambiarBusquedaGrupo = (grupoId, valor) => {
    setBusquedaPorGrupo((prev) => ({ ...prev, [grupoId]: valor }));
  };

  const toggleConfigGrupo = (grupoId) => {
    setConfigAbierta((prev) => ({ ...prev, [grupoId]: !prev[grupoId] }));
  };

  if (estado === 'cargando' || estado === 'error') {
    return (
      <div className="py-12 text-center">
        <p role="status" className="text-sm text-slate-300">
          {estado === 'cargando'
            ? 'Cargando la rotación…'
            : 'No se pudo cargar la rotación. Cierra y vuelve a abrir la matriz.'}
        </p>
      </div>
    );
  }

  const qGlobalNorm = normalizar(busquedaGlobal.trim());
  const filtroGrupoNorm = normalizar(filtroGrupo.trim());

  const activosFiltradosGlobal = qGlobalNorm
    ? activos.filter((p) =>
        [p.nombres, p.apellidos, p.codigo, p.cedula, gradosPorId[p.grado_id]].some((v) =>
          normalizar(v).includes(qGlobalNorm),
        ),
      )
    : activos;

  const sinGrupoCount = activos.filter(({ id }) => !grupos.some((g) => g.miembros.includes(id))).length;
  const columnas = [
    ...grupos,
    ...(sinGrupoCount > 0 || !grupos.length ? [{ id: '', nombre: 'SIN GRUPO', esSinGrupo: true }] : []),
  ];
  const columnasVisibles = filtroGrupoNorm
    ? columnas.filter((g) => normalizar(g.nombre).includes(filtroGrupoNorm))
    : columnas;

  const nombreTurnoPorId = Object.fromEntries(turnos.map((t) => [t.id, t.nombre]));
  const cambiarVista = (id) => {
    if (vistaEditor === id) return;
    setVistaEditor(id);
    if (contenido.current) contenido.current.scrollTop = 0;
  };
  const ambitosCobertura = vistaEditor === 'cobertura' && permisosListos && dias.length && grupos.length ? [
    definirAmbito('rotacion-grupos', 'Rotación · Equipos por día', ['Fecha', 'Equipo', 'Turno', 'Estado', 'Presencias'],
      dias.flatMap(({ fecha, estados }) => estados.map(({ libre, presentes }, i) => [
        fecha, grupos[i].nombre, nombreTurnoPorId[grupos[i].turno], libre ? 'Libre' : 'Trabaja', presentes,
      ])), 'Proyección del ciclo mostrado. Cada presencia corresponde a una persona en un día.'),
    definirAmbito('rotacion-turnos', 'Rotación · Cobertura por turno', ['Fecha', 'Turno', 'Cobertura', 'Presencias', 'Mínimos', 'Faltantes'],
      dias.flatMap(({ fecha, turnos }) => turnos.map(({ id, presentes, minimo }) => [
        fecha, nombreTurnoPorId[id], presentes >= minimo ? 'Cubierto' : 'Faltante', presentes, minimo, Math.max(0, minimo - presentes),
      ])), 'Proyección del ciclo mostrado. Las métricas se acumulan por turno y día.'),
  ] : null;

  return (
    <>
      <nav aria-label="Vistas de la Matriz de Rotación"
        className="flex shrink-0 flex-wrap gap-2 border-b border-slate-800 bg-[#14171c] px-4 py-2 sm:px-6">
        {[
          ['configuracion', 'Configuración'],
          ['cobertura', 'Cobertura diaria'],
        ].map(([id, titulo]) => (
          <Button key={id} size="sm" variant={vistaEditor === id ? 'primary' : 'ghost'}
            disabled={estado === 'guardando'} aria-pressed={vistaEditor === id} onClick={() => cambiarVista(id)}>{titulo}</Button>
        ))}
      </nav>
      <div ref={contenido} tabIndex={0} role="region" aria-label="Editor de rotación"
        className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
      <fieldset disabled={estado === 'guardando'} className="min-w-0 space-y-5">

      {vistaEditor === 'configuracion' && <>
        <section aria-labelledby="rotacion-ciclo" className="space-y-4 rounded-xl border border-slate-700 bg-slate-900/40 p-4">
          <div>
            <h3 id="rotacion-ciclo" className="font-semibold text-slate-100">Define el ciclo</h3>
            <p className="text-sm text-slate-400">Indica cuántos días seguidos se trabaja y se descansa. La rotación se aplica únicamente entre las fechas elegidas.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Input label="Inicio del ciclo" type="date" value={plan.inicio} onChange={(e) => cambiar('inicio', e.target.value)} />
            <Input label="Fin de la rotación" type="date" required min={plan.inicio} max={finMaximo || undefined}
              value={plan.fin || ''} onChange={(e) => cambiar('fin', e.target.value)}
              help="El plan se aplica hasta esta fecha, inclusive." />
            <Input label="Días de trabajo" type="number" min="1" max={MAX_CICLO - 1} value={plan.trabajo} onChange={(e) => cambiar('trabajo', e.target.value)} />
            <Input label="Días de descanso" type="number" min="1" max={MAX_CICLO - 1} value={plan.descanso} onChange={(e) => cambiar('descanso', e.target.value)} />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-200">Cobertura mínima por turno</p>
            <p className="mb-2 text-xs text-slate-400">Para cada turno con integrantes, indica cuántas personas deben estar presentes. Usa 0 en los turnos sin personal asignado.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {turnos.map((turno) => (
                <Input key={turno.id} label={turno.nombre} type="number" min="0" max="999" value={minimos[turno.id] ?? 0}
                  onChange={(e) => cambiar('minimos', { ...plan.minimos, [turno.id]: e.target.value })} />
              ))}
              {!turnos.length && <p className="text-xs text-slate-400">Registra turnos para configurar la cobertura.</p>}
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-100">Organiza los grupos</h3>
            <p className="text-sm text-slate-400">Actualiza los equipos y sus integrantes desde Personal. Se conservan los turnos, los días de descanso y los grupos manuales.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" leftIcon={UsersRound} loading={sincronizando} onClick={importarGruposDesdePersonal}>
              Actualizar desde Personal
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={Plus}
              disabled={sincronizando || grupos.length >= 20}
              onClick={() => {
                const nuevoId = crypto.randomUUID();
                cambiar('grupos', [
                  ...grupos,
                  { id: nuevoId, nombre: `GRUPO ${grupos.length + 1}`, turno: turnos[0]?.id || '', desfase: 0, miembros: [] },
                ]);
                setConfigAbierta((prev) => ({ ...prev, [nuevoId]: true }));
                setFiltroGrupo('');
                setGrupoParaEditar(nuevoId);
              }}
            >
              Añadir grupo
            </Button>
          </div>
          {grupos.length >= 20 && <p className="text-xs text-amber-300">El plan ya tiene 20 grupos. Quita un grupo vacío para añadir otro.</p>}
        </div>

        {/* Barra de búsqueda y ayuda estilo Matriz de Personal */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#ff8a00]/25 bg-[#ff8a00]/5 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="h-4 w-4 text-[#ff8a00] shrink-0" />
              <span>
                Arrastra cualquier integrante de una columna a otra (o usa el selector rápido) para asignarlo a su grupo de rotación.
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              {grupos.length} grupo(s) · {activosFiltradosGlobal.length} activos
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden="true" />
              <input
                type="text"
                value={busquedaGlobal}
                onChange={(e) => setBusquedaGlobal(e.target.value.toLocaleUpperCase('es'))}
                placeholder="Buscar integrante por nombre, grado, código o cédula…"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 pl-9 pr-8 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#ff8a00] focus:outline-none"
              />
              {busquedaGlobal && (
                <button
                  type="button"
                  onClick={() => setBusquedaGlobal('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  aria-label="Limpiar búsqueda de integrantes"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" aria-hidden="true" />
              <input
                type="text"
                value={filtroGrupo}
                onChange={(e) => setFiltroGrupo(e.target.value.toLocaleUpperCase('es'))}
                placeholder="Filtrar columnas por nombre de grupo…"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 pl-9 pr-8 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#ff8a00] focus:outline-none"
              />
              {filtroGrupo && (
                <button
                  type="button"
                  onClick={() => setFiltroGrupo('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  aria-label="Limpiar filtro de grupos"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Tablero Matricial de Grupos (estilo Personal) */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 items-start">
          {columnasVisibles.map((grupo) => {
            const todosColumna = activosFiltradosGlobal.filter(({ id }) =>
              grupo.id ? grupo.miembros.includes(id) : !grupos.some((g) => g.miembros.includes(id)),
            );
            const qCol = busquedaPorGrupo[grupo.id] || '';
            const qColNorm = normalizar(qCol.trim());
            const miembros = qColNorm
              ? todosColumna.filter((p) =>
                  [p.nombres, p.apellidos, p.codigo, p.cedula, gradosPorId[p.grado_id]].some((v) =>
                    normalizar(v).includes(qColNorm),
                  ),
                )
              : todosColumna;

            const esDestino = destinoHover === grupo.id;
            const mostrarConfig = Boolean(configAbierta[grupo.id]) || (Boolean(grupo.id) && !grupo.turno && miembros.length > 0);

            return (
              <div
                key={grupo.id || '__sin_grupo__'}
                ref={grupoParaEditar === grupo.id ? grupoNuevo : undefined}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (destinoHover !== grupo.id) setDestinoHover(grupo.id);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    setDestinoHover((actual) => (actual === grupo.id ? null : actual));
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const personaId = e.dataTransfer.getData('text/plain') || arrastrandoId;
                  setArrastrandoId(null);
                  setDestinoHover(null);
                  if (personaId) mover(personaId, grupo.id);
                }}
                className={`flex flex-col rounded-2xl border transition-all duration-150 ${
                  esDestino
                    ? 'border-2 border-dashed border-[#ff8a00] bg-[#ff8a00]/10 ring-2 ring-[#ff8a00]/30 scale-[1.01]'
                    : grupo.id
                      ? 'border-slate-800 bg-[#12151c] hover:border-slate-700'
                      : 'border-slate-800/90 bg-[#0f131a] hover:border-slate-700'
                }`}
              >
                {/* Cabecera de la columna */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 bg-[#161a23] px-3.5 py-3 rounded-t-2xl">
                  <div className="flex items-center gap-2 min-w-0">
                    {grupo.emoji ? (
                      <span aria-hidden="true" className="text-base leading-none shrink-0"><IconoEquipo emoji={grupo.emoji} /></span>
                    ) : grupo.id ? (
                      <Shield className="h-4 w-4 text-[#ff8a00] shrink-0" aria-hidden="true" />
                    ) : (
                      <UsersRound className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate text-xs font-black uppercase tracking-wide text-white">
                        {grupo.nombre || 'GRUPO SIN NOMBRE'}
                      </h3>
                      {grupo.id && (
                        <p className="truncate text-[10px] text-slate-400">
                          {nombreTurnoPorId[grupo.turno] || 'Sin turno'} · Descanso desde el día {Number(grupo.desfase) + 1}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded-full bg-slate-800 border border-slate-700 px-2 py-0.5 text-[11px] font-mono font-bold text-slate-200">
                      {qColNorm ? `${miembros.length}/${todosColumna.length}` : todosColumna.length}
                    </span>
                    {grupo.id && (
                      <button
                        type="button"
                        onClick={() => toggleConfigGrupo(grupo.id)}
                        title="Configurar nombre, turno y día libre del grupo"
                        className={`rounded-lg p-1 transition ${
                          mostrarConfig
                            ? 'bg-[#ff8a00]/20 text-[#ffd54a]'
                            : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {grupo.id && !grupo.miembros.length && (
                      <button
                        type="button"
                        onClick={() => cambiar('grupos', grupos.filter(({ id }) => id !== grupo.id))}
                        title="Quitar grupo vacío"
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Configuración desplegable del grupo */}
                {grupo.id && mostrarConfig && (
                  <div className="space-y-2.5 border-b border-slate-800/80 bg-[#141821] p-3">
                    <Input
                      label="Nombre del grupo"
                      maxLength={40}
                      value={grupo.nombre}
                      onChange={(e) => editarGrupo(grupo.id, { nombre: e.target.value })}
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Select
                        label="Turno"
                        value={grupo.turno}
                        onChange={(e) => editarGrupo(grupo.id, { turno: e.target.value })}
                      >
                        <option value="">Selecciona un turno</option>
                        {turnos.map((t) => (
                          <option value={t.id} key={t.id}>{t.nombre}</option>
                        ))}
                      </Select>
                      <Input
                        label="Inicio del descanso dentro del ciclo"
                        help="Día 1 es la fecha de inicio del ciclo."
                        type="number"
                        min="1"
                        max={finMaximo ? longitud : MAX_CICLO}
                        value={Number(grupo.desfase) + 1}
                        onChange={(e) => editarGrupo(grupo.id, { desfase: Number(e.target.value) - 1 })}
                      />
                    </div>
                  </div>
                )}

                {/* Buscador interno de la columna */}
                <div className="px-2.5 pt-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    <input
                      type="text"
                      value={qCol}
                      onChange={(e) => cambiarBusquedaGrupo(grupo.id, e.target.value.toLocaleUpperCase('es'))}
                      placeholder={`Buscar en ${grupo.nombre || 'grupo'}…`}
                      className="w-full rounded-lg border border-slate-800 bg-[#0d1016] pl-8 pr-7 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#ff8a00] focus:outline-none"
                    />
                    {qCol && (
                      <button
                        type="button"
                        onClick={() => cambiarBusquedaGrupo(grupo.id, '')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                        aria-label={`Limpiar búsqueda en ${grupo.nombre || 'grupo'}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Integrantes */}
                <div className="p-2.5 space-y-2 min-h-[140px]">
                  {esDestino && (
                    <div className="rounded-xl border border-dashed border-[#ff8a00] bg-[#ff8a00]/15 px-3 py-2 text-center text-[11px] font-bold text-[#ffd54a]">
                      Soltar aquí para mover a {grupo.nombre || 'este grupo'}
                    </div>
                  )}

                  {miembros.length === 0 ? (
                    <div
                      className={`flex flex-col items-center justify-center rounded-xl border border-dashed py-8 px-3 text-center transition ${
                        esDestino
                          ? 'border-[#ff8a00]/60 text-[#ffd54a]'
                          : 'border-slate-800 text-slate-500'
                      }`}
                    >
                      <UsersRound className="h-6 w-6 mb-1.5 opacity-50" />
                      <p className="text-xs font-semibold">{qColNorm ? 'Sin coincidencias' : 'Sin integrantes'}</p>
                      {!qColNorm && <p className="text-[11px] mt-0.5 opacity-80">Arrastra un escolta aquí</p>}
                    </div>
                  ) : (
                    miembros.map((persona) => {
                      const enArrastre = arrastrandoId === persona.id;
                      const grado = persona.grado_id ? gradosPorId[persona.grado_id] : null;
                      return (
                        <div
                          key={persona.id}
                          draggable
                          onDragStart={(e) => {
                            setArrastrandoId(persona.id);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', persona.id);
                          }}
                          onDragEnd={() => {
                            setArrastrandoId(null);
                            setDestinoHover(null);
                          }}
                          className={`group cursor-grab active:cursor-grabbing rounded-xl border p-2.5 transition-all ${
                            enArrastre
                              ? 'opacity-45 scale-[0.98] border-[#ff8a00] bg-[#ff8a00]/10'
                              : 'border-slate-800/90 bg-[#181c26] hover:border-[#ff8a00]/50 hover:bg-[#1d2230]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <GripVertical
                              className="h-4 w-4 shrink-0 text-slate-600 group-hover:text-[#ff8a00] transition"
                              aria-hidden="true"
                            />
                            <MiniAvatar ficha={persona} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {grado && (
                                  <span className="shrink-0 rounded bg-[#ff8a00]/15 border border-[#ff8a00]/40 px-1.5 py-0.2 text-[10px] font-black text-[#ffd54a] font-mono">
                                    {grado}
                                  </span>
                                )}
                                <p className="truncate text-xs font-bold text-slate-100">
                                  {nombreCompleto(persona)}
                                </p>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] font-mono text-slate-400">
                                {persona.codigo || 'S/C'} · C.I. {persona.cedula || '—'}
                              </p>
                            </div>
                          </div>

                          <div className="mt-2 flex items-center justify-end border-t border-slate-800/80 pt-2">
                            <SelectorBuscable nombre="equipos de rotacion"
                              aria-label={`Mover a ${nombreCompleto(persona)}`}
                              value={grupo.id}
                              onChange={(e) => mover(persona.id, e.target.value)}
                              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-slate-200 focus:border-[#ff8a00] focus:outline-none"
                            >
                              <option value="">Sin grupo</option>
                              {grupos.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.nombre || 'Grupo sin nombre'}
                                </option>
                              ))}
                            </SelectorBuscable>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>

      </>}

      {permisosDelRango?.error && (
        <Button variant="outline" onClick={() => {
          setConsultaPermisos(null);
          setReintentoPermisos((valor) => valor + 1);
        }}>Reintentar permisos</Button>
      )}

      {vistaEditor === 'cobertura' && (
        <section className="space-y-3" aria-label="Cobertura diaria">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold">Cobertura diaria</h3>
            {ambitosCobertura && <ReporteModulo archivo="rotacion" ambitos={ambitosCobertura} />}
          </div>
          <p className="text-sm text-slate-400">En cada turno verás el personal disponible frente al mínimo definido. Los permisos aprobados se descuentan de la disponibilidad.</p>
          {permisosListos && dias.length > 0 && grupos.length > 0 && (
            <p className={diasConFaltantes.length ? 'text-sm text-amber-300' : 'text-sm text-emerald-300'}>
              {diasConFaltantes.length ? `${diasConFaltantes.length} de ${dias.length} días con faltantes` : 'La cobertura cumple los mínimos definidos para este ciclo.'}
            </p>
          )}
          {!permisosListos || !dias.length || !grupos.length ? (
            <p role="status" className="text-sm">{permisosDelRango?.error
              ? 'No se pudieron consultar los permisos del ciclo.'
              : !dias.length || !grupos.length
                ? 'Configura un ciclo válido con al menos un grupo.'
                : 'Consultando permisos del ciclo…'}</p>
          ) : (
          <div className="scrollbar-thin overflow-x-auto overscroll-x-contain rounded-2xl border border-slate-800 bg-[#12151c]" tabIndex={0} aria-label="Matriz de cobertura diaria">
            <table className="w-full text-center text-xs">
              <thead className="bg-[#161a23] text-slate-300 uppercase">
                <tr>
                  <th className="whitespace-nowrap p-2.5 text-left font-bold">Fecha</th>
                  {grupos.map((g) => (
                    <th key={g.id} className="min-w-24 p-2.5 font-bold">{g.nombre}</th>
                  ))}
                  {dias[0].turnos.map((t) => (
                    <th key={t.id} className="min-w-24 p-2.5 font-bold text-[#ffd54a]">
                      {turnos.find(({ id }) => id === t.id)?.nombre || 'Turno'}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dias.map(({ fecha, estados, turnos: cobertura }) => (
                  <tr key={fecha} className="border-t border-slate-800/80 hover:bg-slate-800/30">
                    <th scope="row" className="whitespace-nowrap p-2 text-left font-mono font-semibold text-slate-300">
                      <time dateTime={fecha}>{fecha.slice(8)}/{fecha.slice(5, 7)}</time>
                    </th>
                    {estados.map((g, i) => (
                      <td key={grupos[i].id} className={`p-2 font-semibold ${g.libre ? 'text-emerald-400' : 'text-amber-300'}`}>
                        {g.libre ? 'Libre' : `Trabajan ${g.presentes}`}
                      </td>
                    ))}
                    {cobertura.map((t) => (
                      <td key={t.id} className={`p-2 font-mono font-bold ${t.presentes < t.minimo ? 'text-rose-400' : 'text-emerald-400'}`}>
                        {t.presentes}/{t.minimo}{t.presentes < t.minimo ? ' · Falta' : ''}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </section>
      )}
        <section className="space-y-3 rounded-xl border border-slate-700 bg-slate-900/40 p-4">
          <div>
            <h3 className="font-semibold text-slate-100">Revisa y activa la rotación</h3>
            <p className="text-sm text-slate-400">Guardar borrador permite continuar después. Activar rotación aplica el plan al calendario.</p>
            {guardada.borrador && <p className="mt-1 text-sm text-amber-300">Hay un borrador guardado.</p>}
          </div>
          {aviso && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">{aviso}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {vistaEditor === 'configuracion' && <Button type="button" variant="outline" onClick={() => cambiarVista('cobertura')}>Revisar cobertura</Button>}
            <Button type="button" variant="outline" leftIcon={History} onClick={() => setHistorialAbierto(true)}>
              Histórico de rotación
            </Button>
            <Button variant="outline" disabled={estado === 'guardando' || sincronizando} onClick={() => guardar(true)}>
              Guardar borrador
            </Button>
            <Button leftIcon={Save} disabled={Boolean(aviso) || sincronizando} loading={estado === 'guardando'} onClick={() => guardar()}>
              Activar rotación
            </Button>
          </div>
        </section>
        <ModalMotivoCambio
          open={Boolean(rotacionPendiente)}
          personaNombre={rotacionPendiente ? nombreCompleto(rotacionPendiente.persona) : ''}
          origenLabel={rotacionPendiente?.origenLabel}
          destinoLabel={rotacionPendiente?.destinoLabel}
          titulo="Motivo de rotación de personal"
          cargando={guardandoMotivo}
          onClose={() => setRotacionPendiente(null)}
          onConfirm={confirmarRotacion}
        />
        <HistorialRotacionModal
          open={historialAbierto}
          onClose={() => setHistorialAbierto(false)}
        />
      </fieldset>
      </div>
    </>
  );
}

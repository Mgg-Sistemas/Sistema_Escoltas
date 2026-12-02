import { asignacionEnFecha, permisoEnFecha } from '../lib/rotacion.js';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AccionesRapidas from '../components/AccionesRapidas.jsx';
import { catalogoEquipos } from '../lib/equipos.js';
import DisponibilidadEscoltas from '../components/DisponibilidadEscoltas.jsx';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
  Bed,
  Bell,
  Calendar,
  CalendarRange,
  ChevronDown,
  Clock,
  DollarSign,
  MapPin,
  RefreshCw,
  Sparkles,
  UsersRound,
  WalletCards,
} from 'lucide-react';
import { Button, Modal, useToast } from '../components/ui.jsx';
import { api, apiFetch } from '../lib/api.js';
import {
  categoriaEquipo,
  hoyISO,
  nombreCompleto,
  listar,
  TABLAS,
} from '../lib/data.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function Dashboard() {
  const { role, roleLabel, user, profile, puede } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const accesos = useOutletContext();
  const [cargando, setCargando] = useState(true);
  const [resumen, setResumen] = useState(null);
  const [gruposDisponibilidad, setGruposDisponibilidad] = useState({ turno: [], descanso: [], disponibles: [] });

  const [mostrarGrupos, setMostrarGrupos] = useState(false);
  const [personalActivo, setPersonalActivo] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const equipos = useMemo(() => {
    const porGrupo = new Map(catalogoEquipos(categorias).filter(({ id }) => id !== 'todos')
      .map(({ id, label }) => [id, { id, label, integrantes: [] }]));
    for (const persona of personalActivo) {
      const id = categoriaEquipo(persona);
      if (!porGrupo.has(id)) porGrupo.set(id, { id, label: id.toUpperCase(), integrantes: [] });
      porGrupo.get(id).integrantes.push(persona);
    }
    return [...porGrupo.values()];
  }, [categorias, personalActivo]);

  // Estado de disponibilidad personal (para rol escolta / vigilante)
  const [disponibilidadPersonal, setDisponibilidadPersonal] = useState(true);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const fechaHoy = hoyISO();
      const resultados = await Promise.allSettled([
        api.resumenDashboard(),
        listar(TABLAS.escoltas, { select: 'id,nombres,apellidos,codigo,notas', filtros: { estado: 'activo' }, ordenarPor: 'nombres' }),
        listar(TABLAS.asignaciones, { select: 'escolta_id,estado,fecha_inicio,fecha_fin', filtros: [
          { column: 'estado', op: 'in', value: ['activa', 'activo'] },
          { column: 'fecha_inicio', op: 'lte', value: fechaHoy },
        ], ordenarPor: 'fecha_inicio', ascendente: false }),
        listar(TABLAS.permisos, { select: 'escolta_id,estado,fecha_inicio,fecha_fin', filtros: [
          { column: 'estado', value: 'aprobado' },
          { column: 'fecha_inicio', op: 'lte', value: fechaHoy },
        ], ordenarPor: 'fecha_inicio', ascendente: false }),
        apiFetch('/escoltas/categorias'),
      ]);

      if (resultados[4].status === 'fulfilled' && Array.isArray(resultados[4].value)) setCategorias(resultados[4].value);
      if (resultados[0].status === 'fulfilled') setResumen(resultados[0].value);
      const [personal, asignaciones, permisos] = resultados.slice(1);
      const personasActivas = personal.status === 'fulfilled' ? personal.value.filter((persona) => !persona.notas?.includes('[PAPELERA:true]')) : null;
      if (personasActivas) setPersonalActivo(personasActivas);
      if (personal.status === 'fulfilled' && asignaciones.status === 'fulfilled' && permisos.status === 'fulfilled') {
        const descanso = new Set(permisos.value.filter((p) => permisoEnFecha(p, p.escolta_id, fechaHoy)).map((p) => p.escolta_id));
        const turno = new Set(asignaciones.value.filter((a) => asignacionEnFecha(a, a.escolta_id, fechaHoy)).map((a) => a.escolta_id));
        const grupos = { turno: [], descanso: [], disponibles: [] };
        for (const persona of personasActivas) {
          const estado = descanso.has(persona.id) ? 'descanso' : turno.has(persona.id) ? 'turno' : 'disponibles';
          grupos[estado].push(persona);
        }
        setGruposDisponibilidad(grupos);
      } else toast.error('No se pudo actualizar la disponibilidad de Personal');
    } catch (err) {
      toast.error('No se pudo cargar el panel', err.message);
    } finally {
      setCargando(false);
    }
  }, [toast]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  useRealtimeRecarga(cargar, {
    tablas: ['escoltas', 'asignaciones', 'permisos', 'nomina_detalles', 'periodos_nomina', 'ajustes_sistema'],
  });

  // Métricas calculadas operativas (estrictamente basadas en datos reales)
  const enTurnoHoy = gruposDisponibilidad.turno.length;
  const enDescansoHoy = gruposDisponibilidad.descanso.length;
  const totalPersonal = enTurnoHoy + enDescansoHoy + gruposDisponibilidad.disponibles.length;
  const porcentajeDescanso = totalPersonal > 0 ? Math.round((enDescansoHoy / totalPersonal) * 100) : 0;

  // VISTA MÓVIL DEDICADA PARA ESCOLTAS / VIGILANTES (Según maqueta 2 del usuario)
  if (role === 'escolta') {
    return (
      <div className="mx-auto max-w-lg space-y-5 pb-10">
        {/* Cabecera Móvil del Escolta */}
        <div className="rounded-2xl border border-[#333944] bg-[#23272e] p-5 shadow-panel">
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-[#2b3038] border border-[#ff8a00]/40 text-xl font-bold text-[#ff8a00] shadow">
                {profile?.nombres?.[0] || profile?.usuario?.[0]?.toUpperCase() || 'E'}
              </div>
              <span className={`absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 border-[#23272e] ${disponibilidadPersonal ? 'bg-[#29c081]' : 'bg-[#ef4f5e]'}`} />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase font-bold text-slate-400 tracking-wider">Hola,</p>
              <h1 className="truncate text-xl font-extrabold text-slate-100 text-metalico">
                {profile?.full_name || profile?.nombres ? `${profile?.nombres} ${profile?.apellidos || ''}` : 'Carlos Méndez'}
              </h1>
              <p className="text-xs text-[#9aa6b5]">Escolta / Seguridad Operativa</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="font-mono text-[11px] text-[#ff8a00] font-semibold">ID: ESC-0147</span>
                <span className="rounded-full bg-[#29c081]/15 border border-[#29c081]/30 px-2 py-0.5 text-[10px] font-bold text-[#29c081]">
                  {disponibilidadPersonal ? '● Disponible' : '● No disponible'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Acciones Rápidas Móviles */}
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => navigate('/nomina')}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#ff8a00]/40 bg-[#ff8a00] p-3 text-white shadow hover:brightness-110"
          >
            <WalletCards className="h-5 w-5" />
            <span className="text-[11px] font-bold">Nómina</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/permisos?vista=distribucion')}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#333944] bg-[#23272e] p-3 text-slate-200 hover:bg-[#2b3038]"
          >
            <CalendarRange className="h-5 w-5 text-[#ff8a00]" />
            <span className="text-[11px] font-semibold">Turnos</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/permisos')}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#333944] bg-[#23272e] p-3 text-slate-200 hover:bg-[#2b3038]"
          >
            <Bed className="h-5 w-5 text-oro" />
            <span className="text-[11px] font-semibold">Descanso</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/escoltas')}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#333944] bg-[#23272e] p-3 text-slate-200 hover:bg-[#2b3038]"
          >
            <UsersRound className="h-5 w-5 text-slate-400" />
            <span className="text-[11px] font-semibold">Personal</span>
          </button>
        </div>

        {/* Tarjeta Mi Nómina */}
        <div className="rounded-2xl border border-[#ff8a00]/30 bg-gradient-to-r from-[#23272e] to-[#2b3038] p-5 shadow-panel">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
              <WalletCards className="h-4 w-4 text-[#ff8a00]" />
              <span>Mi Nómina Activa</span>
            </div>
            <span className="text-xs text-slate-400">01 – 15 Nov 2026</span>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <div>
              <p className="text-xs text-slate-400">Monto neto quincenal</p>
              <p className="text-2xl font-black text-slate-100">Bs. 14.850,00</p>
              <p className="text-xs font-medium text-oro">$ 350.00 USD (Tasa BCV)</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => navigate('/nomina')}>
              Ver Detalle
            </Button>
          </div>
        </div>

        {/* Próximo Turno y Próximo Descanso (Dual Cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-[#333944] bg-[#23272e] p-4 shadow">
            <div className="flex items-center gap-2 text-xs font-bold text-[#ff8a00]">
              <Calendar className="h-4 w-4" />
              <span>Próximo Turno</span>
            </div>
            <p className="mt-2 text-sm font-bold text-slate-100">Lun, 17 Nov 2026</p>
            <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
              <Clock className="h-3 w-3" /> 08:00 – 20:00 (Diurno)
            </p>
            <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
              <MapPin className="h-3 w-3" /> Planta Principal
            </p>
            <Link to="/permisos?vista=distribucion" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#ff8a00] hover:underline">
              Ver Turnos <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          <div className="rounded-xl border border-[#333944] bg-[#23272e] p-4 shadow">
            <div className="flex items-center gap-2 text-xs font-bold text-oro">
              <Bed className="h-4 w-4" />
              <span>Próximo Descanso</span>
            </div>
            <p className="mt-2 text-sm font-bold text-slate-100">Mar, 18 Nov 2026</p>
            <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
              <Clock className="h-3 w-3" /> 24 Horas reglamentarias
            </p>
            <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
              <Sparkles className="h-3 w-3 text-emerald-400" /> Post-guardia programada
            </p>
            <Link to="/permisos" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-oro hover:underline">
              Ver Calendario <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>

        {/* Toggle de Disponibilidad del Escolta */}
        <div className="rounded-xl border border-[#333944] bg-[#23272e] p-4 flex items-center justify-between shadow">
          <div>
            <span className="text-xs text-slate-400 block font-semibold uppercase">Estado de Disponibilidad</span>
            <span className={`text-sm font-extrabold ${disponibilidadPersonal ? 'text-[#29c081]' : 'text-slate-400'}`}>
              {disponibilidadPersonal ? 'DISPONIBLE PARA SERVICIO' : 'NO DISPONIBLE / EN REPOSO'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setDisponibilidadPersonal((v) => !v);
              toast.success(disponibilidadPersonal ? 'Estado cambiado a No disponible.' : 'Estado cambiado a Disponible.');
            }}
            className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${disponibilidadPersonal ? 'bg-[#29c081]' : 'bg-slate-700'}`}
          >
            <span
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${disponibilidadPersonal ? 'translate-x-7' : 'translate-x-0'}`}
            />
          </button>
        </div>

        {/* Feed de Notificaciones Operativas */}
        <div className="rounded-2xl border border-[#333944] bg-[#23272e] p-4 shadow">
          <div className="flex items-center justify-between pb-3 border-b border-[#333944]">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              <Bell className="h-4 w-4 text-[#ff8a00]" />
              <span>Notificaciones Operativas</span>
            </div>
            <span className="rounded-full bg-[#ef4f5e] px-2 py-0.5 text-[10px] font-bold text-white">3</span>
          </div>

          <div className="divide-y divide-[#333944] text-xs">
            <div className="py-2.5">
              <p className="font-semibold text-slate-200">Cambio de turno confirmado</p>
              <p className="text-slate-400 mt-0.5">Tu turno del 20 Nov fue actualizado a Diurno (Planta Principal).</p>
              <span className="text-[10px] text-slate-500">Hace 12 min</span>
            </div>
            <div className="py-2.5">
              <p className="font-semibold text-slate-200">Nómina disponible para consulta</p>
              <p className="text-slate-400 mt-0.5">El recibo de pago de la quincena actual ya está procesado.</p>
              <span className="text-[10px] text-slate-500">Hace 1 hora</span>
            </div>
            <div className="py-2.5">
              <p className="font-semibold text-slate-200">Revisión de equipamiento y dotación</p>
              <p className="text-slate-400 mt-0.5">Inspección de chalecos y radios en guardia matutina.</p>
              <span className="text-[10px] text-slate-500">Hace 3 horas</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // VISTA ADMINISTRATIVA Y OPERATIVA COMPLETA (para Administradores y Supervisores)
  return (
    <div className="space-y-6">
      {/* Encabezado General del Panel Operativo */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-slate-100 sm:text-3xl text-metalico">
              Dashboard Operativo
            </h1>
            <span className="rounded-full badge-cromo px-2.5 py-0.5 text-[11px] font-extrabold text-[#ff8a00]">
              SEGURIDAD Y VIGILANCIA
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={cargar}
            disabled={cargando}
            leftIcon={RefreshCw}
            aria-busy={cargando}
            className={cargando ? 'motion-safe:animate-pulse' : ''}
          >
            Actualizar
          </Button>
        </div>
      </div>

      <AccionesRapidas {...accesos} />

      {/* FILA 1: 4 INDICADORES CLAVE (KPIs EXACTOS DE LA MAQUETA) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Personal Activo */}
        <Link
          to="/escoltas"
          className="group block rounded-2xl border border-[#333944] bg-[#23272e] p-5 shadow-panel transition hover:border-[#ff8a00] hover:bg-[#282d35] hover:scale-[1.02] cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 group-hover:text-slate-200 transition">Personal Activo</span>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#ff8a00]/15 text-[#ff8a00] border border-[#ff8a00]/30 group-hover:bg-[#ff8a00]/25 transition">
              <UsersRound className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-100">{totalPersonal}</span>
            <span className="text-xs font-bold text-[#29c081] flex items-center gap-0.5">
              ▲ 100% activo
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">Escoltas y vigilantes registrados</p>
        </Link>

        <button type="button" onClick={() => setMostrarGrupos(true)}
          aria-haspopup="dialog"
          className="group block rounded-2xl border border-[#333944] bg-[#23272e] p-5 text-left shadow-panel transition hover:border-amber-400 hover:bg-[#282d35] focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 group-hover:text-slate-200">Grupos</span>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-400">
              <UsersRound className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-black text-slate-100">{equipos.length}</p>
          <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">Ver grupos e integrantes <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></p>
        </button>

        {/* KPI 3: En Descanso */}
        <Link
          to="/permisos"
          className="group block rounded-2xl border border-[#333944] bg-[#23272e] p-5 shadow-panel transition hover:border-blue-400 hover:bg-[#282d35] hover:scale-[1.02] cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 group-hover:text-slate-200 transition">En Descanso</span>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/30 group-hover:bg-blue-500/25 transition">
              <Bed className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-slate-100">{enDescansoHoy}</span>
            <span className="text-xs font-bold text-blue-400">{porcentajeDescanso}% del total</span>
          </div>
          <p className="mt-1 text-xs text-slate-400">Rotación y descanso compensatorio</p>
        </Link>

        {/* KPI 4: Nómina del Período */}
        <Link
          to="/nomina"
          className="group block rounded-2xl border border-[#333944] bg-[#23272e] p-5 shadow-panel transition hover:border-emerald-400 hover:bg-[#282d35] hover:scale-[1.02] cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 group-hover:text-slate-200 transition">Nómina del Período</span>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 group-hover:bg-emerald-500/25 transition">
              <DollarSign className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-100">
              ${Number(resumen?.total_nomina_periodo || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            <span className="text-[11px] font-bold text-emerald-400">
              {resumen?.periodo_abierto ? 'En curso' : 'Sin período'}
            </span>
          </div>
          <p className="mt-1 text-xs text-oro">
            {resumen?.periodo_abierto ? (resumen.periodo_abierto.nombre || `Período ${resumen.periodo_abierto.fecha_inicio} a ${resumen.periodo_abierto.fecha_fin}`) : 'Sin período de nómina abierto'}
          </p>
        </Link>
      </div>

      <Modal open={mostrarGrupos} onClose={() => setMostrarGrupos(false)} title="Grupos de Personal" size="lg">
        <div className="space-y-2">
          {equipos.map(({ id, label, integrantes }) => (
            <details key={id} className="rounded-xl border border-slate-700 bg-slate-900/40">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
                <span className="font-semibold">{label}</span>
                <span className="flex items-center gap-2 text-xs text-slate-400">
                  {integrantes.length} {integrantes.length === 1 ? 'integrante activo' : 'integrantes activos'}
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </span>
              </summary>
              {integrantes.length > 0 ? (
                <ul className="space-y-2 border-t border-slate-700 px-4 py-3 text-sm">
                  {integrantes.map((persona) => (
                    <li key={persona.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span>{nombreCompleto(persona)}</span>
                      {persona.codigo && <span className="font-mono text-xs text-slate-400">{persona.codigo}</span>}
                    </li>
                  ))}
                </ul>
              ) : <p className="border-t border-slate-700 px-4 py-3 text-sm text-slate-400">Sin integrantes activos.</p>}
            </details>
          ))}
        </div>
      </Modal>
      <DisponibilidadEscoltas grupos={gruposDisponibilidad}
        cargando={cargando} />
    </div>
  );
}

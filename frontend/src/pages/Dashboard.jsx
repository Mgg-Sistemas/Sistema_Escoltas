import { asignacionEnFecha, permisoEnFecha } from '../lib/rotacion.js';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { catalogoEquipos } from '../lib/equipos.js';
import AccionesRapidas from '../components/AccionesRapidas.jsx';
import DisponibilidadEscoltas from '../components/DisponibilidadEscoltas.jsx';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import { Link, useOutletContext } from 'react-router-dom';
import {
  ArrowRight,
  Bed,
  ChevronDown,
  DollarSign,
  RefreshCw,
  UsersRound,
} from 'lucide-react';
import { Button, Card, Modal, useToast } from '../components/ui.jsx';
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
  const { role, roleLabel, profile } = useAuth();
  const toast = useToast();
  const accesos = useOutletContext();
  const rutaVista = (ruta) => accesos?.telefono ? `${ruta}${ruta.includes('?') ? '&' : '?'}telefono=1` : ruta;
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
    if (role !== 'escolta') cargar();
  }, [cargar, role]);

  useRealtimeRecarga(cargar, {
    enabled: role !== 'escolta',
    tablas: ['escoltas', 'asignaciones', 'permisos', 'nomina_detalles', 'periodos_nomina', 'ajustes_sistema'],
  });

  // Métricas calculadas operativas (estrictamente basadas en datos reales)
  const enTurnoHoy = gruposDisponibilidad.turno.length;
  const enDescansoHoy = gruposDisponibilidad.descanso.length;
  const totalPersonal = enTurnoHoy + enDescansoHoy + gruposDisponibilidad.disponibles.length;
  const porcentajeDescanso = totalPersonal > 0 ? Math.round((enDescansoHoy / totalPersonal) * 100) : 0;

  if (role === 'escolta') {
    return (
      <div className="space-y-5">
        <Card title={profile?.full_name || profile?.usuario || 'Mi cuenta'} subtitle={roleLabel}
          actions={<Button size="sm" variant="outline" onClick={accesos?.abrirCuenta}>Mi cuenta</Button>} />
        <AccionesRapidas {...accesos} />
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


      {/* FILA 1: 4 INDICADORES CLAVE (KPIs EXACTOS DE LA MAQUETA) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Personal Activo */}
        {accesos?.accesoPersonal ? <>
        <Link
          to={rutaVista('/escoltas')}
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
        </> : null}

        {/* KPI 3: En Descanso */}
        {accesos?.seccionesDescansos?.length ? <>
        <Link
          to={rutaVista('/permisos')}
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
        </> : null}

        {/* KPI 4: Nómina del Período */}
        {accesos?.seccionesNomina?.includes('nomina') ? <>
        <Link
          to={rutaVista('/nomina')}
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
        </> : null}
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
      {accesos?.accesoPersonal && <DisponibilidadEscoltas grupos={gruposDisponibilidad}
        cargando={cargando} />}
    </div>
  );
}

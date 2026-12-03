import MiCuenta from './MiCuenta.jsx';
import FotoConCarga from './FotoConCarga.jsx';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import AccionesRapidas from './AccionesRapidas.jsx';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CircleHelp,
  ClipboardCheck,
  CreditCard,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  ShieldCheck,
  Smartphone,
  Truck,
  UserCog,
  UsersRound,
  WalletCards,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useRealtime } from '../context/RealtimeContext.jsx';
import { Badge, Button } from './ui.jsx';
import { iniciales } from '../lib/data.js';
import { api, apiFetch } from '../lib/api.js';
import { hoyVE, infoDiaBancario } from '../lib/calendarioBancario.js';
import HistorialTasasModal from './HistorialTasasModal.jsx';
import NotificacionesAgrupadasModal from './NotificacionesAgrupadasModal.jsx';
import './VistaTelefono.css';
import { esTelefono, resolverVistasTelefono } from '../lib/vistasTelefono.js';
import { emitirWebPush } from '../lib/webpush.js';

const SECCIONES_NAVEGACION = [
  {
    titulo: 'Operación',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, descripcion: 'Centro de control operativo', exacto: true },
      { to: '/escoltas', label: 'Personal', icon: UsersRound, descripcion: 'Expediente digital y fichas', modulo: 'escoltas' },
      { to: '/permisos', label: 'Descansos y Permisos', icon: ClipboardCheck, descripcion: 'Turnos, cobertura y solicitudes', modulos: ['permisos', 'distribucion'] },
    ],
  },
  {
    titulo: 'Finanzas y Gestión',
    items: [
      { to: '/nomina', label: 'Nómina, Pagos y Recibos', icon: WalletCards, descripcion: 'Nómina, pagos, recibos y gestión de personal', modulos: ['nomina', 'rrhh'] },
    ],
  },
  {
    titulo: 'Sistema y Seguridad',
    items: [
      { to: '/usuarios', label: 'Usuarios y seguridad', icon: UserCog, descripcion: 'Cuentas, roles y autorizaciones', modulo: 'usuarios' },
      { to: '/ajustes', label: 'Configuración', icon: Settings2, descripcion: 'Ajustes y temas visuales', modulo: 'ajustes' },
      { to: '/auditoria', label: 'Auditoría', icon: History, descripcion: 'Bitácora y trazabilidad', modulo: 'auditoria' },
      { to: '/ayuda', label: 'Ayuda', icon: CircleHelp, descripcion: 'Manuales y soporte', modulo: 'ayuda' },
    ],
  },
];

const ETIQUETAS_RUTA = {
  escoltas: 'Escoltas',
  distribucion: 'Distribución',
  permisos: 'Descansos y Permisos',
  nomina: 'Nómina, Pagos y Recibos',
  pagos: 'Pagos',
  usuarios: 'Usuarios y seguridad',
  'roles-permisos': 'Roles y permisos',
  ajustes: 'Ajustes',
  auditoria: 'Auditoría',
  'cambiar-clave': 'Cambiar clave',
  ayuda: 'Ayuda',
};

function EnlaceNav({ item, alNavegar, barra = false, soloIcono = false }) {
  const Icono = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.exacto}
      onClick={alNavegar}
      title={soloIcono ? item.label : undefined}
      className={({ isActive }) =>
        `group flex font-medium transition-all ${
          barra
            ? 'min-h-14 flex-col items-center justify-center gap-0.5 rounded-none px-1 py-1 text-center text-[11px]'
            : soloIcono
              ? 'min-h-10 items-center justify-center rounded-xl p-2'
              : 'min-h-10 items-center gap-2.5 rounded-xl px-3 py-2 text-sm'
        } ${
          isActive
            ? barra
              ? 'text-[#ff8a00] font-bold'
              : 'bg-[#ff8a00] text-white shadow-md font-bold'
            : barra
              ? 'text-[#9aa6b5] hover:text-[#e7ecf3]'
              : 'text-[#9aa6b5] hover:bg-[#2b3038] hover:text-[#e7ecf3]'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icono
            className={`h-4.5 w-4.5 shrink-0 ${
              isActive
                ? barra ? 'text-[#ff8a00]' : 'text-white'
                : 'text-[#ff8a00]/70 group-hover:text-[#ff8a00]'
            }`}
            aria-hidden="true"
          />
          <span className={`min-w-0 truncate ${soloIcono ? 'sr-only' : barra ? 'max-w-full' : 'flex-1 text-left'}`}>{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

export default function Layout() {
  const { user, profile, role, roleLabel, signOut, puede } = useAuth();
  const usuarioId = user?.id;
  const claveTemporal = profile?.must_change_password !== false;
  useEffect(() => {
    if (!usuarioId || claveTemporal) return;
    const consulta = new AbortController();
    let ultimoEnvio = 0;
    function registrar() {
      if (document.visibilityState !== 'visible' || Date.now() - ultimoEnvio < 30_000) return;
      ultimoEnvio = Date.now();
      void apiFetch('/auditoria/presencia', { method: 'POST', senal: consulta.signal }).catch(() => {});
    }
    registrar();
    const intervalo = window.setInterval(registrar, 60_000);
    document.addEventListener('visibilitychange', registrar);
    return () => {
      consulta.abort();
      window.clearInterval(intervalo);
      document.removeEventListener('visibilitychange', registrar);
    };
  }, [usuarioId, claveTemporal]);
  const { conectado, estado: estadoTiempoReal } = useRealtime();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerAbierto, setDrawerAbierto] = useState(false);
  const [menuPlegado, setMenuPlegado] = useState(false);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  const abrirCuenta = () => setCuentaAbierta(true);
  const cuenta = cuentaAbierta && <MiCuenta onClose={() => setCuentaAbierta(false)} />;
  const [tasas, setTasas] = useState(null);
  const [modalTasasAbierto, setModalTasasAbierto] = useState(false);
  const [vistaMovilAbierta, setVistaMovilAbierta] = useState(false);
  const [notificacionesAbiertas, setNotificacionesAbiertas] = useState(false);
  useEffect(() => {
    if (!vistaMovilAbierta) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const cerrarConEscape = (evento) => {
      if (evento.key === 'Escape') setVistaMovilAbierta(false);
    };
    window.addEventListener('keydown', cerrarConEscape);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', cerrarConEscape);
    };
  }, [vistaMovilAbierta]);


  const infoSudebanHoy = useMemo(() => infoDiaBancario(hoyVE()), []);
  const esBancarioHoy = tasas?.esBancario ?? infoSudebanHoy.esBancario;
  const motivoBancarioHoy = tasas?.motivoBancario ?? infoSudebanHoy.motivo;

  const consultarTasas = useCallback(async () => {
    const nuevas = await api.obtenerTasas();
    if (nuevas) setTasas(nuevas);
  }, []);

  useEffect(() => {
    const consultar = () => consultarTasas().catch(() => {});
    consultar();
    const timer = setInterval(consultar, 60_000);
    return () => clearInterval(timer);
  }, [consultarTasas]);

  useRealtimeRecarga(consultarTasas, {
    tablas: ['ajustes_sistema'],
    filtro: ({ nuevo, anterior }) => (nuevo?.clave || anterior?.clave) === 'tasas_historial_v1',
  });

  useEffect(() => {
    setDrawerAbierto(false);
  }, [location.pathname]);

  const [revisionTelefono, setRevisionTelefono] = useState(0);
  const [configTelefono, setConfigTelefono] = useState(null);

  useEffect(() => {
    const consulta = new AbortController();
    if (!user?.id) return;
    apiFetch('/me', { senal: consulta.signal })
      .then((datos) => { if (!consulta.signal.aborted) setConfigTelefono({ id: user.id, datos }); })
      .catch(() => {
        if (!consulta.signal.aborted) setConfigTelefono((prev) => prev?.id === user.id && prev.datos
          ? prev : { id: user.id, error: true });
      });
    return () => consulta.abort();
  }, [user?.id, role, revisionTelefono]);
  useRealtimeRecarga(() => setRevisionTelefono((actual) => actual + 1), {
    tablas: ['roles_permisos', 'rol_permisos', 'roles', 'custom_roles'],
  });
  useRealtimeRecarga((evento) => {
    const tabla = evento?.tabla || '';
    if (tabla === 'permisos_ausencias') {
      emitirWebPush({
        titulo: '📋 Descansos y Permisos',
        cuerpo: 'Se registró o actualizó una solicitud de permiso.',
        url: '/permisos?vista=solicitudes',
        modulo: 'permisos',
        tag: 'escoltas-permisos',
      });
    } else if (tabla === 'pagos_nomina') {
      emitirWebPush({
        titulo: '💵 Nómina y Pagos',
        cuerpo: 'Se registró un nuevo movimiento de pago de nómina.',
        url: '/nomina',
        modulo: 'nomina',
        tag: 'escoltas-nomina',
      });
    } else if (tabla === 'ajustes_sistema') {
      emitirWebPush({
        titulo: '🛡️ Cambio / Rotación de Personal',
        cuerpo: 'Se registró un cambio de equipo o rotación de personal.',
        url: '/escoltas',
        modulo: 'personal',
        tag: 'escoltas-rotacion',
      });
    }
  }, {
    tablas: ['permisos_ausencias', 'pagos_nomina', 'ajustes_sistema'],
    filtro: ({ tabla, nuevo, anterior }) => tabla !== 'ajustes_sistema'
      || (nuevo?.clave || anterior?.clave) === 'personal.rotaciones.v1',
  });

  const configuracion = configTelefono?.id === user?.id ? configTelefono?.datos : null;
  const rolPersonalizado = !['admin', 'supervisor', 'contador', 'escolta', 'rrhh', 'chofer'].includes(role);
  const accesoModulo = useCallback((modulo) => {
    const permiso = configuracion?.permisos?.[modulo];
    const lectura = permiso?.lectura === true || permiso?.full === true;
    if (rolPersonalizado) return modulo === 'ayuda' || (['escoltas', 'distribucion', 'permisos'].includes(modulo) && lectura);
    if (role === 'escolta' && ['escoltas', 'distribucion', 'permisos', 'rrhh', 'nomina'].includes(modulo)) return lectura;
    return puede(modulo);
  }, [puede, rolPersonalizado, configuracion, role]);
  const seccionesDescansos = ['permisos', 'distribucion'].filter(accesoModulo);
  const accesosDashboard = {
    accesoPersonal: accesoModulo('escoltas'),
    seccionesDescansos,
    seccionesNomina: ['nomina', 'rrhh'].filter(accesoModulo),
  };
  const seccionesFiltradas = useMemo(() => SECCIONES_NAVEGACION.map((sec) => ({
    ...sec,
    items: sec.items.flatMap((item) => {
      if (item.modulos) {
        const modulos = item.modulos.filter(accesoModulo);
        return modulos.length ? [{ ...item, modulos }] : [];
      }
      return !item.modulo || accesoModulo(item.modulo) ? [item] : [];
    }),
  })).filter((sec) => sec.items.length > 0), [accesoModulo]);

  const todosLosItems = useMemo(
    () => seccionesFiltradas.flatMap((sec) => sec.items),
    [seccionesFiltradas],
  );

  const accesosTelefono = resolverVistasTelefono(todosLosItems, configuracion, role);
  const accesosDashboardTelefono = {
    accesoPersonal: accesosTelefono.some(({ to }) => to === '/escoltas'),
    seccionesDescansos: accesosTelefono.find(({ to }) => to === '/permisos')?.secciones || [],
    seccionesNomina: accesosTelefono.find(({ to }) => to === '/nomina')?.secciones || [],
  };
  const vistaEscolta = role === 'escolta';
  const soloTelefono = configuracion?.solo_telefono === true;
  const desdeTelefono = esTelefono();
  const parametrosVista = new URLSearchParams(location.search);
  const solicitaTelefono = parametrosVista.get('telefono') === '1';
  parametrosVista.delete('telefono');
  const esInicio = location.pathname === '/';
  const segmentos = location.pathname.split('/').filter(Boolean);
  const migas = [
    { label: 'Inicio', to: '/' },
    ...segmentos.map((segmento, indice) => ({
      label: ETIQUETAS_RUTA[segmento] || segmento,
      to: `/${segmentos.slice(0, indice + 1).join('/')}`,
    })),
  ];

  const cerrarSesion = async () => {
    try {
      setCerrandoSesion(true);
      await signOut();
      navigate('/login', { replace: true });
    } catch {
      // Manejado por AuthContext
    } finally {
      setCerrandoSesion(false);
    }
  };

  const movilPrincipal = [
    todosLosItems[0],
    todosLosItems.find((item) => item.to === '/escoltas'),
    todosLosItems.find((item) => item.to === '/permisos'),
    todosLosItems.find((item) => item.to === '/nomina') || todosLosItems.find((item) => item.to === '/usuarios'),
  ].filter(Boolean);

  if (soloTelefono || solicitaTelefono || desdeTelefono) {
    if (!configuracion && !configTelefono?.error) return <p className="p-6">Cargando pantallas…</p>;
    if (configTelefono?.error) return <p className="p-6" role="alert">No se pudo cargar la configuración de teléfono.</p>;

    if (soloTelefono && !vistaEscolta && esInicio && accesosTelefono.length === 1) {
      return <Navigate replace to={accesosTelefono[0].to + '?telefono=1'} />;
    }
    const ruta = ['/distribucion', '/asistencias'].includes(location.pathname) ? '/permisos'
      : ['/rrhh', '/pagos'].includes(location.pathname) ? '/nomina' : location.pathname;
    if (!esInicio && !accesosTelefono.some(({ to }) => to === ruta)) {
      return <Navigate replace to="/?telefono=1" />;
    }
    return (
      <main className="mx-auto min-h-dvh w-full max-w-[668px] pb-[env(safe-area-inset-bottom)]">
        {cuenta}
        <div className="telefono-barra">
          {!esInicio && (vistaEscolta || accesosTelefono.length > 1 || !soloTelefono) && (
            <Link className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#ff8a00]/40 bg-[#ff8a00]/10 px-3 text-sm font-semibold text-[#ffd07a]" to={soloTelefono ? '/?telefono=1' : '/'}>
              ← {soloTelefono ? 'Mis pantallas' : 'Inicio'}
            </Link>
          )}
          <Button size="sm" variant="ghost" onClick={abrirCuenta}>Mi cuenta</Button>
          {solicitaTelefono && !desdeTelefono && !soloTelefono && (
            <Link replace to={{ pathname: location.pathname, search: parametrosVista.toString(), hash: location.hash }}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#ff8a00]/40 bg-[#ff8a00]/10 px-3 text-sm font-semibold text-[#ffd07a]">
              <Monitor className="h-4 w-4" aria-hidden="true" /> Volver a vista PC
            </Link>
          )}
          <button type="button" className="ml-auto min-h-11 rounded-xl border border-slate-700/70 px-3 text-sm font-semibold text-slate-300 hover:bg-slate-800" onClick={cerrarSesion} disabled={cerrandoSesion}>Cerrar sesión</button>
        </div>
        {esInicio ? (
          <div className="px-4 py-4">
            <AccionesRapidas {...accesosDashboardTelefono} telefono alternativas={accesosTelefono} />
          </div>
        ) : (
          <div className="min-w-0 px-4 py-4">
            <Outlet context={{ ...accesosDashboardTelefono, telefono: true, abrirCuenta }} />
          </div>
        )}
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#1c1f24] text-[#e7ecf3]">
      {cuenta}
      {/* Barra superior oscura carbón */}
      <header className={`sticky top-0 z-30 border-b border-[#333944] bg-[#23272e]/95 backdrop-blur shadow-sm ${esInicio ? "hidden md:block" : ""}`}>
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-3 px-4 sm:px-6">
          <button
            type="button"
            aria-label="Abrir menú"
            onClick={() => setDrawerAbierto(true)}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#9aa6b5] hover:bg-[#2b3038] hover:text-white md:hidden"
          >
            <Menu className="h-6 w-6" aria-hidden="true" />
          </button>

          <div className="flex min-w-0 items-center gap-3">
            <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2b3038] border border-[#ff8a00]/30 shadow-inner">
              <img
                src="/logo-escoltas.png"
                alt="Emblema de Seguridad Escoltas"
                className="h-8 w-8 object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-extrabold leading-tight sm:text-base text-metalico">
                  ESCOLTAS
                </p>
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full badge-cromo px-2 py-0.5 text-[10px] font-bold text-[#ff8a00]">
                  <Moon className="h-2.5 w-2.5 text-oro" /> Seguridad y Vigilancia
                </span>
              </div>
              <p className="hidden text-xs text-[#9aa6b5] sm:block">Control de Personal, Servicios, Turnos y Nómina</p>
            </div>
          </div>

          {/* Ticker de Tasas Oficiales BCV, Euro y PMP Binance en Vivo (clic -> Historial, Edición y Calendario SUDEBAN) */}
          <button
            type="button"
            onClick={() => setModalTasasAbierto('tasas')}
            title={`Clic para ver historial de tasas, editar manualmente o ver el calendario bancario SUDEBAN${esBancarioHoy ? ` · HOY ES DÍA BANCARIO (${motivoBancarioHoy || 'No hábil'})` : ''}`}
            className="hidden md:flex items-center gap-2 rounded-xl bg-[#1c1f24] border border-[#333944] hover:border-[#ff8a00] hover:bg-[#242831] px-3 py-1.5 shadow-inner ml-2 transition cursor-pointer"
          >
            <span className={`h-2 w-2 rounded-full shrink-0 ${esBancarioHoy ? 'bg-amber-400' : 'bg-[#29c081]'} animate-pulse`} />
            <div className="flex items-center gap-2.5 font-mono text-[11px]">
              <span title="Dólar Oficial Banco Central de Venezuela">
                <span className="text-slate-400 font-sans font-semibold mr-1">BCV:</span>
                <strong className="text-slate-100">Bs. {tasas ? Number(tasas.bcv_usd).toFixed(2) : '924.35'}</strong>
              </span>
              <span className="text-[#333944]">|</span>
              <span className="hidden xl:inline" title="Euro Oficial Banco Central de Venezuela">
                <span className="text-slate-400 font-sans font-semibold mr-1">EUR:</span>
                <strong className="text-oro">Bs. {tasas ? Number(tasas.bcv_eur).toFixed(2) : '1,011.73'}</strong>
              </span>
              <span className="hidden xl:inline text-[#333944]">|</span>
              <span title="Promedio Ponderado Binance P2P USDT/VES">
                <span className="text-slate-400 font-sans font-semibold mr-1">Binance:</span>
                <strong className="text-amber-400">Bs. {tasas ? Number(tasas.pmp_binance).toFixed(2) : '1,094.00'}</strong>
              </span>
              {tasas?.fuente === 'manual' && (
                <span className="rounded bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 font-sans text-[10px] font-bold text-amber-300">
                  Manual
                </span>
              )}
              {esBancarioHoy && (
                <span
                  className="rounded bg-amber-500/20 border border-amber-500/50 px-1.5 py-0.5 font-sans text-[10px] font-bold text-amber-300"
                  title={`Día Bancario SUDEBAN (${motivoBancarioHoy || 'No hábil'}): fecha valor BCV ${tasas?.diaEfectivoNombre || infoSudebanHoy.diaEfectivoNombre} ${tasas?.fecha_valor || infoSudebanHoy.fechaEfectivaBcv}`}
                >
                  🏛 Bancario
                </span>
              )}
            </div>
          </button>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                conectado
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
              }`}
              title={`Tiempo real: ${estadoTiempoReal}`}
            >
              <span className={`h-2 w-2 rounded-full ${conectado ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
              <span className="hidden sm:inline">{conectado ? 'En vivo' : estadoTiempoReal === 'reconectando' ? 'Reconectando' : 'Conectando'}</span>
            </span>

            <button
              type="button"
              onClick={() => setVistaMovilAbierta(true)}
              title="Previsualizar Vista Móvil / Teléfono"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold text-[#ff8a00] bg-[#1c1f24] border border-[#ff8a00]/40 hover:bg-[#2b3038] transition-all shadow-sm"
            >
              <Smartphone className="h-4 w-4" />
              <span className="hidden xl:inline">Vista Teléfono</span>
            </button>

            {puede('ajustes') && (
              <NavLink
                to="/ajustes"
                aria-label="Ajustes del sistema"
                title="Ajustes"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#9aa6b5] transition-colors hover:bg-[#2b3038] hover:text-[#ff8a00]"
              >
                <Settings2 className="h-4.5 w-4.5" aria-hidden="true" />
              </NavLink>
            )}

            <button
              type="button"
              onClick={() => setNotificacionesAbiertas(true)}
              aria-label="Notificaciones agrupadas"
              title="Notificaciones agrupadas y Push"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#9aa6b5] transition-colors hover:bg-[#2b3038] hover:text-[#ff8a00]"
            >
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
            </button>

            <NavLink
              to="/ayuda"
              aria-label="Ir a la ayuda"
              title="Ayuda"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#9aa6b5] transition-colors hover:bg-[#2b3038] hover:text-[#ff8a00]"
            >
              <CircleHelp className="h-4.5 w-4.5" aria-hidden="true" />
            </NavLink>

            <div className="hidden items-center gap-2 border-l border-[#333944] pl-3 md:flex">
              <div className="text-right">
                <p className="max-w-[160px] truncate text-sm font-semibold text-[#e7ecf3]">
                  {profile?.full_name || profile?.usuario || 'Usuario'}
                </p>
                <p className="text-xs text-[#9aa6b5]">{roleLabel}</p>
              </div>
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#2b3038] border border-[#ff8a00]/40 text-xs font-bold text-[#ff8a00]">
                <FotoConCarga referencia={profile?.avatar_url} className="h-full w-full rounded-full"
                  claseImagen="object-cover" alternativa={iniciales(profile) || 'US'} />
              </div>
              <Button size="sm" variant="ghost" onClick={abrirCuenta}>Mi cuenta</Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={cerrarSesion}
                loading={cerrandoSesion}
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Sidebar escritorio oscuro (Gris carbón #23272e) */}
      <aside className={`fixed inset-y-0 left-0 top-16 z-20 hidden flex-col border-r border-[#333944] bg-[#23272e] md:flex shadow-panel ${menuPlegado ? 'w-16' : 'w-64'}`}>
        <div className={`flex min-h-12 items-center gap-2 border-b border-[#333944] ${menuPlegado ? 'justify-center px-2' : 'justify-between px-3'}`}>
          {!menuPlegado && <span className="text-xs font-bold uppercase tracking-wider text-[#9aa6b5]">Navegación</span>}
          <button type="button" aria-controls="menu-lateral" aria-expanded={!menuPlegado}
            aria-label={menuPlegado ? 'Desplegar menú lateral' : 'Plegar menú lateral'}
            title={menuPlegado ? 'Desplegar menú lateral' : 'Plegar menú lateral'}
            onClick={() => setMenuPlegado((actual) => !actual)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-brand-300 hover:bg-[#2b3038] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500">
            {menuPlegado ? <PanelLeftOpen size={19} aria-hidden="true" /> : <PanelLeftClose size={19} aria-hidden="true" />}
          </button>
        </div>

        <nav id="menu-lateral" className={`scrollbar-thin flex-1 space-y-4 overflow-y-auto py-4 ${menuPlegado ? 'px-2' : 'px-3'}`} aria-label="Navegación principal">
          {seccionesFiltradas.map((seccion) => (
            <div key={seccion.titulo} className="space-y-1">
              <div className={menuPlegado ? 'sr-only' : 'px-3 pb-1 pt-1 text-[11px] font-bold uppercase tracking-wider text-[#6a7585]'}>
                {seccion.titulo}
              </div>
              {seccion.items.map((item) => (
                <EnlaceNav key={item.to} item={item} soloIcono={menuPlegado} />
              ))}
            </div>
          ))}
        </nav>

        {!menuPlegado && <div className="border-t border-[#333944] p-3">
          <div className="rounded-xl bg-[#1c1f24] border border-[#333944] p-3">
            <div className="flex items-center justify-between">
              <Badge tone="naranja">{roleLabel}</Badge>
              <span className="text-[11px] text-[#29c081] font-medium flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-[#29c081] animate-ping" /> Activo
              </span>
            </div>
          </div>
        </div>}
      </aside>

      {/* Drawer móvil */}
      {drawerAbierto && (
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Menú de navegación">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setDrawerAbierto(false)} aria-hidden="true" />
          <div className="relative flex h-full w-[85%] max-w-xs flex-col bg-[#23272e] border-r border-[#333944] shadow-panel animate-fade-in">
            <div className="flex items-center justify-between border-b border-[#333944] px-4 py-4">
              <div className="flex items-center gap-2">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#2b3038] border border-[#333944]">
                  <img
                    src="/logo-escoltas.png"
                    alt="Emblema de Seguridad Escoltas"
                    className="h-8 w-8 object-contain"
                  />
                </div>
                <div>
                  <p className="text-sm font-bold text-metalico">ESCOLTAS</p>
                  <p className="text-xs text-[#9aa6b5]">Seguridad y Vigilancia</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cerrar menú"
                onClick={() => setDrawerAbierto(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#9aa6b5] hover:bg-[#2b3038] hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-3 py-4" aria-label="Navegación móvil">
              {seccionesFiltradas.map((seccion) => (
                <div key={seccion.titulo} className="space-y-1">
                  <div className="px-3 pb-1 pt-1 text-[11px] font-bold uppercase tracking-wider text-[#6a7585]">
                    {seccion.titulo}
                  </div>
                  {seccion.items.map((item) => (
                    <EnlaceNav key={item.to} item={item} alNavegar={() => setDrawerAbierto(false)} />
                  ))}
                </div>
              ))}
            </nav>

            <div className="border-t border-[#333944] p-4">
              <div className="mb-3 flex items-center gap-3">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#2b3038] border border-[#ff8a00]/50 text-sm font-bold text-[#ff8a00]">
                  <FotoConCarga referencia={profile?.avatar_url} className="h-full w-full rounded-full"
                  claseImagen="object-cover" alternativa={iniciales(profile) || 'US'} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#e7ecf3]">{profile?.full_name || profile?.usuario || 'Usuario'}</p>
                  <p className="text-xs text-[#9aa6b5]">{roleLabel}</p>
                </div>
              </div>
              <Button variant="ghost" fullWidth onClick={() => {
                setDrawerAbierto(false);
                abrirCuenta();
              }}>Mi cuenta</Button>
              <Button variant="outline" fullWidth onClick={cerrarSesion} loading={cerrandoSesion} leftIcon={LogOut}>
                Cerrar sesión
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Contenido principal con fondo carbón */}
      <main className={`mx-auto max-w-[1600px] px-4 pb-32 pt-6 sm:px-6 md:pb-12 md:pt-8 bg-[#1c1f24] min-h-[calc(100vh-64px)] ${menuPlegado ? 'md:ml-16' : 'md:ml-64'}`}>
        {esInicio && (
          <div className="md:hidden">
            <div className="mb-2 flex items-center justify-between gap-2 border-b border-[#333944] pb-2">
              {!vistaEscolta ? (
                <Button size="sm" variant="outline" leftIcon={Menu} onClick={() => setDrawerAbierto(true)}>Menú</Button>
              ) : <span />}
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" onClick={abrirCuenta}>Mi cuenta</Button>
                <Button size="sm" variant="ghost" onClick={cerrarSesion} disabled={cerrandoSesion}>Salir</Button>
              </div>
            </div>
          </div>
        )}
        <div>
          <nav aria-label="Ruta de navegación" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-[#9aa6b5]">
            {migas.map((miga, indice) => (
              <React.Fragment key={miga.to}>
                {indice > 0 && <span aria-hidden="true" className="text-[#6a7585]">/</span>}
                <NavLink
                  to={miga.to}
                  className={indice === migas.length - 1 ? 'font-semibold text-[#ff8a00]' : 'hover:text-[#e7ecf3]'}
                >
                  {miga.label}
                </NavLink>
              </React.Fragment>
            ))}
          </nav>
          <Outlet context={{ ...accesosDashboard, abrirCuenta }} />
        </div>
      </main>

      {/* Barra inferior móvil */}
      <nav
        className={`fixed inset-x-0 bottom-0 z-30 grid-cols-5 border-t border-[#333944] bg-[#23272e]/95 pb-safe backdrop-blur md:hidden shadow-lg ${esInicio ? "hidden" : "grid"}`}
        aria-label="Navegación rápida"
      >
        {movilPrincipal.map((item) => (
          <EnlaceNav
            key={item.to}
            item={item}
            barra
            alNavegar={() => setDrawerAbierto(false)}
          />
        ))}
        <button
          type="button"
          onClick={() => setDrawerAbierto(true)}
          className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
            !movilPrincipal.some((item) => location.pathname.startsWith(item.to) && item.to !== '/')
              ? 'text-[#ff8a00] font-bold'
              : 'text-[#9aa6b5] hover:text-[#e7ecf3]'
          }`}
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
          Más
        </button>
      </nav>

      <HistorialTasasModal
        open={Boolean(modalTasasAbierto)}
        pestanaInicial={modalTasasAbierto || 'tasas'}
        tasasActivas={tasas}
        onTasasActualizadas={setTasas}
        onClose={() => setModalTasasAbierto(false)}
      />

      <NotificacionesAgrupadasModal
        open={notificacionesAbiertas}
        onClose={() => setNotificacionesAbiertas(false)}
      />

      {vistaMovilAbierta && createPortal(
        <div className="fixed inset-0 z-[105] flex items-center justify-center bg-black/80 p-3"
          role="dialog" aria-modal="true" aria-label="Vista Teléfono"
          onClick={() => setVistaMovilAbierta(false)}>
          <div className="telefono-previsualizacion" onClick={(evento) => evento.stopPropagation()}>
            <header className="telefono-barra">
              <h2 className="flex-1 text-sm font-semibold">Vista Teléfono</h2>
              <Button size="sm" variant="outline" leftIcon={Monitor} onClick={() => setVistaMovilAbierta(false)}>
                Volver a vista PC
              </Button>
            </header>
            <div className="telefono-previsualizacion__contenido">
              <AccionesRapidas {...accesosDashboardTelefono} telefono alternativas={accesosTelefono}
                alNavegar={() => setVistaMovilAbierta(false)} />
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

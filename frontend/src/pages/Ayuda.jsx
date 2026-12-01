import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  Search,
  ShieldCheck,
  UsersRound,
  WalletCards,
} from 'lucide-react';
import ReporteModulo from '../components/ReporteModulo.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const FLUJOS_VISUALES = [
  {
    titulo: 'Flujo de Personal y Rotación',
    icono: UsersRound,
    color: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
    pasos: ['Alta con listas buscables', 'Asignación de Equipo', 'Cambio / Rotación + Motivo', 'Histórico y Reportes'],
  },
  {
    titulo: 'Flujo de Nómina y Pagos',
    icono: WalletCards,
    color: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
    pasos: ['Período Abierto', 'Bonos y Extras ($)', 'Pago Único o Múltiple ($ / Bs)', 'Recibos MGG en Lote'],
  },
  {
    titulo: 'Flujo de Descansos y Permisos',
    icono: ClipboardCheck,
    color: 'text-sky-300 border-sky-500/30 bg-sky-500/10',
    pasos: ['Solicitud + Motivo', 'Aprobación / Rechazo', 'Calendario de Descansos', 'Imagen PNG por Grupos'],
  },
];

const GUIA = [
  {
    titulo: 'Ingresar con usuario o huella biométrica',
    pasos: [
      'Entra con tu usuario y contraseña, o usa «Entrar con huella» si ya vinculaste tu dispositivo en Mi cuenta.',
      'Si olvidaste la clave, usa «¿Olvidaste tu contraseña?» en el ingreso o solicita apoyo al administrador.',
    ],
  },
  {
    titulo: 'Usar el sistema desde el teléfono',
    pasos: [
      'Toca cualquiera de las tarjetas grandes de «Mis pantallas» para ir directo al módulo.',
      'Activa las notificaciones push en «Mi cuenta» para recibir alertas nativas en tiempo real.',
    ],
  },
  {
    titulo: 'Registrar personal y rotaciones con motivo',
    modulo: 'escoltas',
    ruta: '/escoltas',
    destino: 'Personal',
    pasos: [
      'En «Registrar Personal» usa las listas buscables para elegir Área/Sede, Cargo, Turno y Grado, o crea un nuevo valor en el sitio.',
      'Usa los filtros combinables para segmentar por equipo, estado, grado o vigencia de carnet.',
      'Al mover un integrante de equipo o rotación, indica siempre el motivo para alimentar el Histórico filtrable y los reportes.',
    ],
  },
  {
    titulo: 'Solicitar, revisar permisos y exportar calendario',
    modulo: 'permisos',
    ruta: '/permisos',
    destino: 'Descansos y permisos',
    pasos: [
      'Al crear una solicitud, detalla el motivo. Tanto el solicitante como el revisor pueden ver el motivo guardado en todo momento.',
      'Desde el botón «Reporte» del módulo puedes descargar el calendario de descansos como imagen PNG agrupada por equipos o imprimirlo.',
    ],
  },
  {
    titulo: 'Gestionar nómina, bonos, pagos múltiples y recibos',
    modulo: 'nomina',
    ruta: '/nomina',
    destino: 'Nómina, pagos y recibos',
    pasos: [
      'Edita cada detalle mediante el flujo guiado (horas extras, bonos, deducciones) revisando siempre la moneda activa.',
      'Puedes registrar un pago consolidado o pagos múltiples/fraccionados en $ USD o Bs. (con conversión de apoyo).',
      'Usa «Imprimir recibos en lote» para descargar todos los comprobantes formato MGG en un solo PDF.',
    ],
  },
  {
    titulo: 'Administrar usuarios y seguridad',
    modulo: 'usuarios',
    ruta: '/usuarios',
    destino: 'Usuarios y seguridad',
    pasos: [
      'En «Usuarios», asigna roles o vincula fichas de personal. El usuario administrador principal es inmutable por seguridad.',
      'En «Roles y permisos», define exactamente qué pantallas de PC y de teléfono ve cada rol.',
    ],
  },
];

function normalizar(texto) {
  return String(texto || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

export default function Ayuda() {
  const { puede } = useAuth();
  const [busqueda, setBusqueda] = useState('');
  const termino = normalizar(busqueda);
  const tareas = GUIA.filter(({ titulo, pasos, modulo }) =>
    (!modulo || puede(modulo)) && normalizar([titulo, ...pasos].join(' ')).includes(termino),
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">Manual de usuario</h1>
          <p className="mt-1 text-sm text-slate-300">Mapa visual de procesos y guía paso a paso del sistema.</p>
        </div>
        <ReporteModulo
          titulo="Ayuda y Manual de Usuario"
          archivo="ayuda"
          columnas={['Tema', 'Módulo', 'Destino', 'Pasos']}
          filas={GUIA.filter(({ modulo }) => !modulo || puede(modulo))
            .map(({ titulo, pasos, modulo, destino }) => [titulo, modulo || 'General', destino || 'Sistema', pasos.join(' · ')])}
        />
      </header>

      {/* Diagramas visuales estilo Lacanterra */}
      <section aria-label="Diagramas de flujo del sistema" className="grid gap-3 md:grid-cols-3">
        {FLUJOS_VISUALES.map(({ titulo, icono: Icono, color, pasos }) => (
          <div key={titulo} className="rounded-2xl border border-slate-700/80 bg-[#141820] p-4 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <span className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border ${color}`}>
                <Icono className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-bold text-slate-100">{titulo}</h2>
            </div>
            <ol className="space-y-2">
              {pasos.map((paso, idx) => (
                <li key={paso} className="flex items-center gap-2 text-xs text-slate-300">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ff8a00]/20 font-mono text-[11px] font-bold text-[#ffd07a]">
                    {idx + 1}
                  </span>
                  <span className="flex-1 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">{paso}</span>
                  {idx < pasos.length - 1 && <ArrowRight className="hidden h-3 w-3 shrink-0 text-slate-500" aria-hidden="true" />}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </section>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3.5 h-5 w-5 text-brand-400" aria-hidden="true" />
        <input
          type="search"
          value={busqueda}
          onChange={(evento) => setBusqueda(evento.target.value.toLocaleUpperCase('es'))}
          placeholder="Buscar turno, permiso, recibo, rotación…"
          aria-label="Buscar en el manual"
          className="min-h-12 w-full rounded-xl border border-slate-700 bg-slate-900 pl-11 pr-4 text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-400"
        />
      </div>

      <div className="space-y-2">
        {tareas.map(({ titulo, pasos, ruta, destino }) => (
          <details key={titulo} className="group rounded-xl border border-slate-700 bg-slate-900/60">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold text-slate-100">
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#ff8a00]" aria-hidden="true" />
                {titulo}
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="space-y-3 border-t border-slate-800 px-4 py-3 text-sm text-slate-300">
              <ol className="list-decimal space-y-1.5 pl-5">
                {pasos.map((paso) => <li key={paso}>{paso}</li>)}
              </ol>
              {ruta && (
                <Link
                  to={ruta}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#ff8a00]/40 bg-[#ff8a00]/10 px-3 text-xs font-semibold text-[#ffd07a] hover:bg-[#ff8a00]/20"
                >
                  Ir a {destino || titulo} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          </details>
        ))}
        {!tareas.length && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/40 p-4 text-sm text-slate-400">
            <CircleHelp className="h-4 w-4" aria-hidden="true" />
            No hay temas que coincidan con "{busqueda}".
          </div>
        )}
      </div>
    </div>
  );
}

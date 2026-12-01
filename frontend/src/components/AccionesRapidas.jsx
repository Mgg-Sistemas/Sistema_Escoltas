import React from 'react';
import { ArrowUpRight, Banknote, CalendarDays, FolderPlus, ListPlus, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from './ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function AccionesRapidas({ accesoPersonal, seccionesDescansos = [], seccionesNomina = [], telefono = false }) {
  const { role } = useAuth();
  const verPermisos = seccionesDescansos.includes('permisos');
  const gestionarPersonal = accesoPersonal && ['admin', 'supervisor'].includes(role);
  const acciones = [
    { id: 'pagar-nomina', titulo: 'Pagar nómina', to: '/nomina?vista=nomina', icono: Banknote,
      descripcion: 'Registrar pagos por período', color: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300', borde: 'hover:border-emerald-400/60',
      disponible: seccionesNomina.includes('nomina') && ['admin', 'contador'].includes(role) },
    { id: 'proximos-descansos', titulo: 'Próximos descansos', to: '/permisos', icono: CalendarDays,
      descripcion: 'Consultar el calendario', color: 'border-sky-400/20 bg-sky-400/10 text-sky-300', borde: 'hover:border-sky-400/60',
      disponible: verPermisos },
    { id: 'agregar-personal', titulo: 'Agregar escolta o tropa', to: '/escoltas', icono: UserPlus,
      descripcion: 'Registrar una ficha de personal', color: 'border-orange-400/20 bg-orange-400/10 text-orange-300', borde: 'hover:border-orange-400/60',
      disponible: gestionarPersonal },
    { id: 'crear-grupo', titulo: 'Crear grupo', to: '/escoltas', icono: FolderPlus,
      descripcion: 'Crear un equipo de personal', color: 'border-violet-400/20 bg-violet-400/10 text-violet-300', borde: 'hover:border-violet-400/60',
      disponible: accesoPersonal && role === 'admin' },
    { id: 'solicitar-permiso', titulo: 'Solicitar permiso', to: '/permisos?vista=solicitudes', icono: ListPlus,
      descripcion: 'Enviar una solicitud de permiso', color: 'border-amber-400/20 bg-amber-400/10 text-amber-300', borde: 'hover:border-amber-400/60',
      disponible: verPermisos && ['admin', 'supervisor', 'escolta'].includes(role) },
  ].filter(({ disponible }) => disponible);

  if (!acciones.length) return null;

  return (
    <Card title="Acciones rápidas">
      <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
        {acciones.map(({ id, titulo, to, icono: Icono, descripcion, color, borde }) => (
          <Link key={id} to={telefono ? to + (to.includes('?') ? '&' : '?') + 'telefono=1' : to}
            state={{ accionRapida: id }}
            className={`group relative flex min-h-20 items-center gap-3 rounded-xl border border-[#414853] bg-[#2b3038] p-3 pr-8
              transition-colors hover:bg-[#303640] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff8a00]
              sm:min-h-36 sm:flex-col sm:items-start sm:justify-between sm:p-4 ${borde}`}>
            <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${color}`}>
              <Icono className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold leading-snug text-slate-100">{titulo}</span>
              <span className="mt-1 block text-xs leading-snug text-slate-400">{descripcion}</span>
            </span>
            <ArrowUpRight className="absolute right-3 top-3 h-4 w-4 text-slate-400 group-hover:text-slate-100"
              aria-hidden="true" />
          </Link>
        ))}
      </div>
    </Card>
  );
}

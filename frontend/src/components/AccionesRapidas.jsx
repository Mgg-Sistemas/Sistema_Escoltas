import React from 'react';
import { ArrowUpRight, Banknote, CalendarDays, FolderPlus, History, IdCard, ListPlus, ReceiptText, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from './ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function AccionesRapidas({ accesoPersonal, seccionesDescansos = [], seccionesNomina = [], telefono = false, alNavegar, alternativas = [] }) {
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
    { id: 'mis-turnos', titulo: 'Mis turnos', to: '/permisos?vista=distribucion', icono: CalendarDays,
      descripcion: 'Consultar tus asignaciones', color: 'border-sky-400/20 bg-sky-400/10 text-sky-300', borde: 'hover:border-sky-400/60',
      disponible: telefono && role === 'escolta' && seccionesDescansos.includes('distribucion') },
    { id: 'mi-ficha', titulo: 'Personal', to: '/escoltas', icono: IdCard,
      descripcion: 'Consultar el directorio y tu ficha', color: 'border-orange-400/20 bg-orange-400/10 text-orange-300', borde: 'hover:border-orange-400/60',
      disponible: telefono && role === 'escolta' && accesoPersonal },
    { id: 'mi-nomina', titulo: 'Mi nómina', to: '/nomina?vista=recibos', icono: ReceiptText,
      descripcion: 'Consultar tus recibos de nómina', color: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300', borde: 'hover:border-emerald-400/60',
      disponible: telefono && role === 'escolta' && seccionesNomina.includes('nomina') },
    { id: 'mis-anticipos', titulo: 'Mis anticipos', to: '/nomina?vista=rrhh', icono: Banknote,
      descripcion: 'Consultar tus anticipos y préstamos', color: 'border-violet-400/20 bg-violet-400/10 text-violet-300', borde: 'hover:border-violet-400/60',
      disponible: telefono && role === 'escolta' && seccionesNomina.includes('rrhh') },
    { id: 'auditoria', titulo: 'Auditoría', to: '/auditoria', icono: History,
      descripcion: 'Consultar la bitácora de actividad', color: 'border-orange-400/20 bg-orange-400/10 text-orange-300', borde: 'hover:border-orange-400/60',
      disponible: telefono && alternativas.some(({ to }) => to === '/auditoria') },
  ].filter(({ disponible }) => disponible);

  const visibles = acciones.length ? acciones : alternativas.map(({ to, icon, etiqueta, label, descripcion }) => ({
    id: to, to, titulo: etiqueta || label, icono: icon || ArrowUpRight, descripcion,
    color: 'border-orange-400/20 bg-orange-400/10 text-orange-300', borde: 'hover:border-orange-400/60',
  }));
  if (!visibles.length) return null;

  return (
    <Card title="Acciones rápidas">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
        {visibles.map(({ id, titulo, to, icono: Icono, descripcion, color, borde }, indice) => (
          <Link key={id} to={telefono ? to + (to.includes('?') ? '&' : '?') + 'telefono=1' : to}
            state={acciones.length ? { accionRapida: id } : undefined} onClick={alNavegar}
            className={`group relative flex min-h-28 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-[#414853] bg-[#2b3038] p-3 text-center
              transition-transform active:scale-[0.98] hover:bg-[#303640] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff8a00]
              ${indice === 0 ? 'col-span-2 border-[#ff8a00]/60 sm:col-span-1' : ''}
              sm:min-h-36 sm:items-start sm:justify-between sm:rounded-xl sm:border sm:p-4 sm:text-left ${borde}`}>
            <span className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${color}`}>
              <Icono className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold leading-snug text-slate-100">{titulo}</span>
              <span className="mt-1 hidden text-xs leading-snug text-slate-400 sm:block">{descripcion}</span>
            </span>
            <ArrowUpRight className="absolute right-3 top-3 hidden h-4 w-4 text-slate-400 group-hover:text-slate-100 sm:block"
              aria-hidden="true" />
          </Link>
        ))}
      </div>
    </Card>
  );
}

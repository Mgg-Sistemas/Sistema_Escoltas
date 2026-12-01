import React from 'react';
import { Banknote, CalendarDays, FolderPlus, ListPlus, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from './ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function AccionesRapidas({ accesoPersonal, seccionesDescansos = [], seccionesNomina = [], telefono = false }) {
  const { role } = useAuth();
  const verPermisos = seccionesDescansos.includes('permisos');
  const gestionarPersonal = accesoPersonal && ['admin', 'supervisor'].includes(role);
  const acciones = [
    { id: 'pagar-nomina', titulo: 'Pagar nómina', to: '/nomina?vista=nomina', icono: Banknote,
      disponible: seccionesNomina.includes('nomina') && ['admin', 'contador'].includes(role) },
    { id: 'proximos-descansos', titulo: 'Próximos descansos', to: '/permisos', icono: CalendarDays,
      disponible: verPermisos },
    { id: 'agregar-personal', titulo: 'Agregar escolta o tropa', to: '/escoltas', icono: UserPlus,
      disponible: gestionarPersonal },
    { id: 'crear-grupo', titulo: 'Crear grupo', to: '/escoltas', icono: FolderPlus,
      disponible: accesoPersonal && role === 'admin' },
    { id: 'solicitar-permiso', titulo: 'Solicitar permiso', to: '/permisos', icono: ListPlus,
      disponible: verPermisos && ['admin', 'supervisor', 'escolta'].includes(role) },
  ].filter(({ disponible }) => disponible);

  if (!acciones.length) return null;

  return (
    <Card title="Acciones rápidas">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        {acciones.map(({ id, titulo, to, icono: Icono }) => (
          <Link key={id} to={telefono ? to + (to.includes('?') ? '&' : '?') + 'telefono=1' : to}
            state={{ accionRapida: id }}
            className="flex min-h-12 items-center gap-2.5 rounded-xl border border-[#414853] bg-[#2b3038] px-3 py-2 text-sm font-semibold text-slate-100 transition hover:border-[#ff8a00] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff8a00]">
            <Icono className="h-5 w-5 shrink-0 text-[#ff8a00]" aria-hidden="true" />
            {titulo}
          </Link>
        ))}
      </div>
    </Card>
  );
}

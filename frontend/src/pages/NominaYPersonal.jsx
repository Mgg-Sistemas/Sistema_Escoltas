import React from 'react';
import { Link, Navigate, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';
import { Banknote, FileSpreadsheet, History, ReceiptText } from 'lucide-react';
import Nomina from './Nomina.jsx';
import Rrhh from './Rrhh.jsx';
import ActividadEscolta from '../components/ActividadEscolta.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const SECCIONES = [
  { id: 'nomina', modulo: 'nomina', titulo: 'Cargar nómina', icono: FileSpreadsheet },
  { id: 'recibos', modulo: 'nomina', titulo: 'Recibos de nómina', icono: ReceiptText },
  { id: 'historial', modulo: 'nomina', titulo: 'Historial de pagos', icono: History },
  { id: 'rrhh', modulo: 'rrhh', titulo: 'Préstamos y anticipos', icono: Banknote },
];

export function RedirigirNomina({ vista }) {
  const { search, hash } = useLocation();
  const parametros = new URLSearchParams(search);
  parametros.set('vista', vista);
  return <Navigate to={`/nomina?${parametros}${hash}`} replace />;
}

export default function NominaYPersonal() {
  const { seccionesNomina = [] } = useOutletContext() || {};
  const { role } = useAuth();
  const [params] = useSearchParams();
  const habilitadas = SECCIONES.filter(({ modulo, id }) => seccionesNomina.includes(modulo) && (role !== 'escolta' || id !== 'nomina'));
  const vista = params.get('vista') === 'pagos' ? 'historial' : params.get('vista');
  const actual = habilitadas.find(({ id }) => id === vista) || habilitadas[0];
  if (!actual) return <p role="alert">Tu rol no tiene acceso a Nómina, Pagos y Recibos.</p>;

  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">Nómina, Pagos y Recibos</h1>
      {habilitadas.length > 1 && (
        <nav className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-[#0e1217] p-1.5"
          aria-label="Secciones de Nómina, Pagos y Recibos">
          {habilitadas.map(({ id, titulo, icono: Icono }) => {
            const destino = new URLSearchParams(params);
            destino.set('vista', id);
            const activa = actual.id === id;
            return (
              <Link key={id} to={`?${destino}`} aria-current={activa ? 'page' : undefined}
                className={`flex min-h-10 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${activa
                  ? 'bg-gradient-to-r from-[#ff8a00] to-[#e67a00] text-black shadow-lg shadow-[#ff8a00]/20'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'}`}>
                <Icono className={`h-4 w-4 shrink-0 ${activa ? 'text-black' : 'text-[#ff8a00]'}`} aria-hidden="true" />
                {titulo}
              </Link>
            );
          })}
        </nav>
      )}
      {actual.modulo === 'rrhh' ? (role === 'escolta' ? <ActividadEscolta /> : <Rrhh />) : <Nomina pestanaActiva={actual.id} />}
    </section>
  );
}

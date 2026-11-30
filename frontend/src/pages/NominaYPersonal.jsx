import React from 'react';
import { Link, Navigate, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';
import Nomina from './Nomina.jsx';
import Rrhh from './Rrhh.jsx';

const SECCIONES = [
  { id: 'nomina', titulo: 'Nómina y pagos', Vista: Nomina },
  { id: 'rrhh', titulo: 'Gestión de personal', Vista: Rrhh },
];

export function RedirigirRrhh() {
  const { search, hash } = useLocation();
  const parametros = new URLSearchParams(search);
  parametros.set('vista', 'rrhh');
  return <Navigate to={`/nomina?${parametros}${hash}`} replace />;
}

export default function NominaYPersonal() {
  const { seccionesNomina = [] } = useOutletContext() || {};
  const [params] = useSearchParams();
  const habilitadas = SECCIONES.filter(({ id }) => seccionesNomina.includes(id));
  const actual = habilitadas.find(({ id }) => id === params.get('vista')) || habilitadas[0];
  if (!actual) return <p role="alert">Tu rol no tiene acceso a Nómina, Pagos y Recibos.</p>;

  const { Vista } = actual;
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">Nómina, Pagos y Recibos</h1>
      {habilitadas.length > 1 && (
        <nav className="flex flex-wrap gap-2" aria-label="Secciones de Nómina, Pagos y Recibos">
          {habilitadas.map(({ id, titulo }) => {
            const destino = new URLSearchParams(params);
            destino.set('vista', id);
            return <Link key={id} to={`?${destino}`} aria-current={actual.id === id ? 'page' : undefined}
              className={`rounded-xl border px-4 py-2 text-sm font-semibold ${actual.id === id ? 'border-brand-500 text-brand-300' : 'border-slate-700'}`}>
              {titulo}
            </Link>;
          })}
        </nav>
      )}
      <Vista />
    </section>
  );
}

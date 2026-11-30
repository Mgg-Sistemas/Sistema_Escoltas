import React from 'react';
import { Link, Navigate, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';
import MatrizRotacion from '../components/MatrizRotacion.jsx';
import Distribucion from './Distribucion.jsx';
import Permisos from './Permisos.jsx';

const SECCIONES = [
  { id: 'permisos', nombre: 'Descansos y permisos', Vista: Permisos },
  { id: 'distribucion', nombre: 'Turnos y distribución', Vista: Distribucion },
];

export function RedirigirDistribucion() {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  params.set('vista', 'distribucion');
  return <Navigate replace to={`/permisos?${params}${hash}`} />;
}

export default function DescansosYPermisos() {
  const { seccionesDescansos = [] } = useOutletContext() || {};
  const [params] = useSearchParams();
  const disponibles = SECCIONES.filter(({ id }) => seccionesDescansos.includes(id));
  const actual = disponibles.find(({ id }) => id === params.get('vista')) || disponibles[0];
  if (!actual) return <p role="alert">Tu rol no tiene acceso a Descansos y Permisos.</p>;

  const { Vista } = actual;
  return (
    <section className="min-w-0 space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">Descansos y Permisos</h1>
      {disponibles.length > 1 && (
        <nav className="flex flex-wrap gap-2" aria-label="Secciones de Descansos y Permisos">
          {disponibles.map(({ id, nombre }) => {
            const destino = new URLSearchParams(params);
            destino.set('vista', id);
            return <Link key={id} to={`?${destino}`} aria-current={actual.id === id ? 'page' : undefined}
              className={`rounded-xl border px-4 py-2 text-sm font-semibold ${actual.id === id ? 'border-brand-500 text-brand-300' : 'border-slate-700'}`}>
              {nombre}
            </Link>;
          })}
        </nav>
      )}
      <MatrizRotacion />
      <Vista />
    </section>
  );
}

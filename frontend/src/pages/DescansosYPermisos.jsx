import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, useOutletContext } from 'react-router-dom';
import MatrizRotacion from '../components/MatrizRotacion.jsx';
import ReporteModulo from '../components/ReporteModulo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { listar } from '../lib/data.js';
import { CLAVE_ROTACION, leerRotacion } from '../lib/rotacion.js';
import Permisos from './Permisos.jsx';

const CARGANDO = { cargando: true, filas: [] };

export function RedirigirOperacion({ vista }) {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  if (vista) params.set('vista', vista);
  else params.delete('vista');
  return <Navigate replace to={`/permisos${params.size ? '?' + params : ''}${hash}`} />;
}

export default function DescansosYPermisos() {
  const { seccionesDescansos = [] } = useOutletContext() || {};
  const { role } = useAuth();
  const [permisos, setReportePermisos] = useState(CARGANDO);
  const [rotacion, setRotacion] = useState(null);
  const verPermisos = seccionesDescansos.includes('permisos');
  const verTurnos = seccionesDescansos.includes('distribucion');

  useEffect(() => {
    if (role !== 'admin' || (!verPermisos && !verTurnos)) return;
    let vigente = true;
    listar('ajustes_sistema', { select: 'valor', filtros: { clave: CLAVE_ROTACION } })
      .then(([fila]) => { if (vigente && fila?.valor) setRotacion(leerRotacion(fila.valor).activa); })
      .catch(() => {});
    return () => { vigente = false; };
  }, [role, verPermisos, verTurnos]);

  if (!verPermisos && !verTurnos) return <p role="alert">Tu rol no tiene acceso a Descansos y Permisos.</p>;

  const planActivo = role === 'admin' ? rotacion : null;

  return (
    <section className="min-w-0 space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">Descansos y Permisos</h1>
      <MatrizRotacion alGuardar={setRotacion} acciones={verPermisos && (
        <ReporteModulo titulo="Descansos y permisos" archivo="descansos-y-permisos"
          columnas={['Registro', 'Personal', 'Tipo / Asignado a', 'Turno', 'Inicio', 'Fin', 'Estado']}
          filas={permisos.filas}
          deshabilitado={permisos.cargando} />
      )} />
      {verPermisos && <Permisos alCambiarReporte={setReportePermisos} rotacion={planActivo} />}
    </section>
  );
}

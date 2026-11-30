import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';
import MatrizRotacion from '../components/MatrizRotacion.jsx';
import ReporteModulo from '../components/ReporteModulo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { listar } from '../lib/data.js';
import { CLAVE_ROTACION, leerRotacion } from '../lib/rotacion.js';
import Asistencias from './Asistencias.jsx';
import Distribucion from './Distribucion.jsx';
import Permisos from './Permisos.jsx';

const CARGANDO = { cargando: true, filas: [] };

export function RedirigirOperacion({ vista }) {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  params.set('vista', vista);
  return <Navigate replace to={`/permisos?${params}${hash}`} />;
}

export default function DescansosYPermisos() {
  const { seccionesDescansos = [] } = useOutletContext() || {};
  const { role } = useAuth();
  const [params] = useSearchParams();
  const [permisos, setReportePermisos] = useState(CARGANDO);
  const [turnos, setReporteTurnos] = useState(CARGANDO);
  const [rotacion, setRotacion] = useState(null);
  const verPermisos = seccionesDescansos.includes('permisos');
  const verAsistencia = seccionesDescansos.includes('asistencias');
  const verTurnos = seccionesDescansos.includes('distribucion');

  useEffect(() => {
    if (role !== 'admin' || (!verPermisos && !verAsistencia)) return;
    let vigente = true;
    listar('ajustes_sistema', { select: 'valor', filtros: { clave: CLAVE_ROTACION } })
      .then(([fila]) => { if (vigente && fila?.valor) setRotacion(leerRotacion(fila.valor).activa); })
      .catch(() => {});
    return () => { vigente = false; };
  }, [role, verPermisos, verAsistencia]);

  if (!verPermisos && !verTurnos && !verAsistencia) return <p role="alert">Tu rol no tiene acceso a Descansos y Permisos.</p>;

  const planActivo = role === 'admin' ? rotacion : null;
  const secciones = [
    verPermisos && <Permisos key="permisos" alCambiarReporte={setReportePermisos} rotacion={planActivo} />,
    verTurnos && <Distribucion key="turnos" alCambiarReporte={setReporteTurnos} />,
    verAsistencia && <Asistencias key="asistencias" rotacion={planActivo} />,
  ];
  const vista = params.get('vista');
  const indice = vista === 'asistencias' ? 2 : vista === 'distribucion' ? 1 : 0;
  if (indice) secciones.unshift(...secciones.splice(indice, 1));

  return (
    <section className="min-w-0 space-y-5">
      <h1 className="text-2xl font-bold sm:text-3xl">Descansos y Permisos</h1>
      <MatrizRotacion alGuardar={setRotacion} acciones={(verTurnos || verPermisos) && (
        <ReporteModulo titulo="Descansos, permisos y turnos" archivo="descansos-permisos-turnos"
          columnas={['Registro', 'Personal', 'Tipo / Asignado a', 'Turno', 'Inicio', 'Fin', 'Estado']}
          filas={[...(verPermisos ? permisos.filas : []), ...(verTurnos ? turnos.filas : [])]}
          deshabilitado={(verPermisos && permisos.cargando) || (verTurnos && turnos.cargando)} />
      )} />
      {secciones}
    </section>
  );
}

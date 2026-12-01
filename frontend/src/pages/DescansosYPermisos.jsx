import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';
import BotonRestablecerModulo from '../components/BotonRestablecerModulo.jsx';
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
  const [parametros] = useSearchParams();
  const [permisos, setReportePermisos] = useState(CARGANDO);
  const [revisionRotacion, setRevisionRotacion] = useState(0);
  const [rotacion, setRotacion] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const verPermisos = seccionesDescansos.includes('permisos');
  const verTurnos = seccionesDescansos.includes('distribucion');

  useEffect(() => {
    if (role !== 'admin' || (!verPermisos && !verTurnos)) return;
    let vigente = true;
    listar('ajustes_sistema', { select: 'valor', filtros: { clave: CLAVE_ROTACION } })
      .then(([fila]) => { if (vigente) setRotacion(fila?.valor ? leerRotacion(fila.valor).activa : null); })
      .catch(() => {});
    return () => { vigente = false; };
  }, [role, verPermisos, verTurnos, refreshKey, revisionRotacion]);
  useRealtimeRecarga(() => setRevisionRotacion((valor) => valor + 1), {
    tablas: ['ajustes_sistema'], enabled: role === 'admin',
    filtro: ({ nuevo, anterior }) => (nuevo?.clave || anterior?.clave) === CLAVE_ROTACION,
  });

  if (!verPermisos && !verTurnos) return <p role="alert">Tu rol no tiene acceso a Descansos y Permisos.</p>;

  const mostrarSolicitudes = verPermisos && parametros.get('vista') === 'solicitudes';
  const planActivo = role === 'admin' ? rotacion : null;

  return (
    <section className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold sm:text-3xl">Descansos y Permisos</h1>
        <BotonRestablecerModulo
          modulo="descansos"
          label="Restablecer Descansos"
          onRestablecido={() => {
            setRotacion(null);
            setRefreshKey((k) => k + 1);
          }}
        />
      </div>
      {verPermisos && (
        <nav aria-label="Vistas de Descansos y Permisos"
          className="flex flex-wrap gap-2 rounded-2xl border border-slate-800 bg-[#0e1217] p-1.5">
          {[['descansos', 'Descansos'], ['solicitudes', 'Solicitudes']].map(([vista, titulo]) => {
            const activa = (vista === 'solicitudes') === mostrarSolicitudes;
            const destino = new URLSearchParams(parametros);
            destino.set('vista', vista);
            return (
              <Link key={vista} to={`?${destino}`} aria-current={activa ? 'page' : undefined}
                className={`flex min-h-10 items-center rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${activa
                  ? 'bg-[#ff8a00] text-black'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'}`}>
                {titulo}
              </Link>
            );
          })}
        </nav>
      )}
      {!mostrarSolicitudes && <MatrizRotacion key={`rot-${refreshKey}`} alGuardar={setRotacion} acciones={verPermisos && (
        <ReporteModulo titulo="Descansos y permisos" archivo="descansos-y-permisos"
          columnas={['Registro', 'Personal', 'Tipo / Asignado a', 'Turno', 'Inicio', 'Fin', 'Estado']}
          filas={permisos.filas}
          deshabilitado={permisos.cargando} />
      )} />}
      {verPermisos && <Permisos key={`perm-${refreshKey}`} mostrarSolicitudes={mostrarSolicitudes}
        alCambiarReporte={setReportePermisos} rotacion={planActivo} />}
    </section>
  );
}

import { reporteOperacion } from '../reportes/fuentesReportes.js';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';
import BotonRestablecerModulo from '../components/BotonRestablecerModulo.jsx';
import MatrizRotacion from '../components/MatrizRotacion.jsx';
import PanelCalendarioImagen from '../components/PanelCalendarioImagen.jsx';
import ReporteModulo from '../components/ReporteModulo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { listar } from '../lib/data.js';
import { CLAVE_ROTACION, leerRotacion } from '../lib/rotacion.js';
import { apiFetch } from '../lib/api.js';
import { catalogoEquipos } from '../lib/equipos.js';
import { Select } from '../components/ui.jsx';
import { mesActualCaracas } from '../lib/calendarioImagen.js';
import Permisos from './Permisos.jsx';
import ActividadEscolta from '../components/ActividadEscolta.jsx';

export function RedirigirOperacion({ vista }) {
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  if (vista) params.set('vista', vista);
  else params.delete('vista');
  return <Navigate replace to={`/permisos${params.size ? '?' + params : ''}${hash}`} />;
}

export default function DescansosYPermisos() {
  const { seccionesDescansos = [], modoInterfaz = 'pro' } = useOutletContext() || {};
  const lite = modoInterfaz === 'lite';
  const { role, user } = useAuth();
  const [parametros] = useSearchParams();
  const [revisionRotacion, setRevisionRotacion] = useState(0);
  const [rotacion, setRotacion] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [solicitudesPendientes, setSolicitudesPendientes] = useState(0);
  const [grupoId, setGrupoId] = useState('todos');
  const [filtrosCalendario, setFiltrosCalendario] = useState(() => ({ mes: mesActualCaracas(), busqueda: '', filtroEstado: '' }));
  const [categorias, setCategorias] = useState([]);
  const verPermisos = seccionesDescansos.includes('permisos');
  const verTurnos = seccionesDescansos.includes('distribucion');

  const grupos = useMemo(() => catalogoEquipos(categorias), [categorias]);
  const planActivo = role === 'admin' ? rotacion : null;
  const soloUsuario = role === 'escolta' ? user?.id : undefined;
  const cargarReporte = useMemo(() => reporteOperacion(verPermisos, verTurnos, {
    grupoId, grupos, mes: filtrosCalendario.mes, rotacion: planActivo, soloUsuario,
  }), [verPermisos, verTurnos, grupoId, grupos, filtrosCalendario.mes, planActivo, soloUsuario]);
  useEffect(() => {
    let vigente = true;
    apiFetch('/escoltas/categorias').then((lista) => {
      if (vigente && Array.isArray(lista)) setCategorias(lista);
    }).catch(() => {});
    return () => { vigente = false; };
  }, [refreshKey]);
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

  if (role === 'escolta' && verTurnos && (!verPermisos || parametros.get('vista') === 'distribucion')) {
    return <ActividadEscolta turnos />;
  }

  const mostrarSolicitudes = verPermisos && parametros.get('vista') === 'solicitudes';

  return (
    <section className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold sm:text-3xl">Descansos y Permisos</h1>
        {!lite && <div className="flex flex-wrap items-center gap-2">
          <ReporteModulo
            archivo="descansos-y-permisos"
            cargarAmbitos={cargarReporte}
            extraSeccion={<PanelCalendarioImagen rotacion={planActivo} grupoId={grupoId} onGrupo={setGrupoId} grupos={grupos}
              filtrosCalendario={filtrosCalendario} onFiltrosCalendario={setFiltrosCalendario} />}
          />
          <BotonRestablecerModulo
          modulo="descansos"
          label="Restablecer Descansos"
          onRestablecido={() => {
            setRotacion(null);
            setRefreshKey((k) => k + 1);
          }}
        />
        </div>}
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
                {vista === 'solicitudes' && solicitudesPendientes > 0 ? `${titulo} (${solicitudesPendientes})` : titulo}
              </Link>
            );
          })}
        </nav>
      )}
      {(mostrarSolicitudes || !verPermisos) && <div className="max-w-xs">
        <Select label="Grupo de Personal" value={grupoId} onChange={(evento) => setGrupoId(evento.target.value)}
          options={grupos.map(({ id, label }) => ({ value: id, label }))} />
      </div>}
      {!lite && !mostrarSolicitudes && <MatrizRotacion key={`rot-${refreshKey}`} alGuardar={setRotacion} />}
      {verPermisos && <Permisos key={`perm-${refreshKey}`} mostrarSolicitudes={mostrarSolicitudes} rotacion={planActivo} onPendientes={setSolicitudesPendientes} grupoId={grupoId} grupos={grupos}
        lite={lite} onGrupo={setGrupoId} filtrosCalendario={filtrosCalendario} onFiltrosCalendario={setFiltrosCalendario} />}
    </section>
  );
}

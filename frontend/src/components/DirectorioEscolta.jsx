import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronRight, IdCard } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import { apiFetch } from '../lib/api.js';
import { catalogoEquipos } from '../lib/equipos.js';
import { Badge, Button, Card, Input, Select, buttonClasses } from './ui.jsx';

const normalizar = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLocaleLowerCase('es');

export default function DirectorioEscolta({ pro = false }) {
  const [params] = useSearchParams();
  const [personal, setPersonal] = useState(null);
  const [equipos, setEquipos] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [equipoId, setEquipoId] = useState('');
  const [error, setError] = useState('');
  const cargar = useCallback(async (senal) => {
    try {
      const [filas, categorias] = await Promise.all([
        apiFetch('/me/directorio', { senal }),
        apiFetch('/escoltas/categorias', { senal }).catch(() => []),
      ]);
      if (senal?.aborted) return;
      setPersonal(filas);
      setEquipos(categorias);
      setError('');
    } catch (err) {
      if (!senal?.aborted) setError(err.message);
    }
  }, []);
  useEffect(() => {
    const consulta = new AbortController();
    void cargar(consulta.signal);
    return () => consulta.abort();
  }, [cargar]);
  useRealtimeRecarga(() => cargar(), { tablas: ['escoltas', 'ajustes_sistema', 'roles_permisos'] });

  const agrupados = useMemo(() => {
    const nombres = new Map(catalogoEquipos(equipos).map(({ id, label }) => [id, label]));
    const mapa = new Map();
    for (const persona of personal ?? []) {
      if (!mapa.has(persona.equipo)) mapa.set(persona.equipo, []);
      mapa.get(persona.equipo).push(persona);
    }
    return [...new Set([...nombres.keys(), ...mapa.keys()])].filter((id) => mapa.has(id))
      .map((id) => ({ id, nombre: nombres.get(id) || id.toLocaleUpperCase('es'), personas: mapa.get(id) }));
  }, [personal, equipos]);

  const filtro = normalizar(busqueda);
  const equipoActivo = pro && agrupados.some(({ id }) => id === equipoId) ? equipoId : '';
  const visibles = agrupados.filter(({ id }) => !equipoActivo || id === equipoActivo).map((grupo) => ({
    ...grupo,
    personas: normalizar(grupo.nombre).includes(filtro) ? grupo.personas : grupo.personas.filter((p) => normalizar(p.nombre).includes(filtro)),
  })).filter(({ personas }) => personas.length);
  const ficha = new URLSearchParams(params);
  ficha.set('vista', 'mi-ficha');

  return <Card title="Personal operativo" subtitle={personal ? `${personal.length} integrantes activos` : undefined}
    actions={<Link to={`?${ficha}`} className={buttonClasses({ variant: 'outline', size: 'sm' })}>
      <IdCard size={16} aria-hidden="true" /> Mi ficha
    </Link>}>
    {error ? <div className="space-y-2"><p role="alert">{error}</p><Button size="sm" variant="outline" onClick={() => cargar()}>Reintentar</Button></div>
      : !personal ? <p role="status">Cargando personal…</p>
        : <div className="space-y-3">
          <div className={pro ? 'grid gap-3 sm:grid-cols-2' : undefined}>
            <Input label="Buscar por nombre o grupo" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
            {pro && <Select label="Equipo" value={equipoActivo} onChange={(e) => setEquipoId(e.target.value)}>
              <option value="">Todos los equipos</option>
              {agrupados.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
            </Select>}
          </div>
          {!visibles.length && <p className="text-sm text-slate-400">{filtro || equipoActivo ? 'No hay coincidencias.' : 'No hay personal activo.'}</p>}
          {visibles.map(({ id, nombre, personas }) => <details key={`${id}-${filtro}-${equipoActivo}`} open={Boolean(filtro || equipoActivo)}
            className="group overflow-hidden rounded-xl border border-slate-700">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 bg-[#303640] px-3 py-2 text-sm [&::-webkit-details-marker]:hidden">
              <ChevronRight size={18} aria-hidden="true" className="shrink-0 group-open:rotate-90" />
              <strong className="flex-1 break-words">{nombre}</strong>
              <Badge tone="azul">{personas.length}</Badge>
            </summary>
            <ul className="divide-y divide-slate-700 px-3">
              {personas.map((persona) => <li key={persona.id} className="py-2.5 text-sm">{persona.nombre}</li>)}
            </ul>
          </details>)}
        </div>}
  </Card>;
}

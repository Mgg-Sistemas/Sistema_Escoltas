import React, { useEffect, useMemo, useState } from 'react';
import { CalendarRange, Plus, Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { listar, nombreCompleto, TABLAS } from '../lib/data.js';
import { supabase } from '../lib/supabase.js';
import { calcularRotacion, CLAVE_ROTACION, leerRotacion, MAX_CICLO } from '../lib/rotacion.js';
import { Button, Card, Input, Select, useToast } from './ui.jsx';

const fechaLocal = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' }).format(new Date());
const planInicial = () => ({ trabajo: 21, descanso: 7, inicio: fechaLocal(), grupos: [], minimos: {} });

export default function MatrizRotacion({ acciones, alGuardar }) {
  const { role } = useAuth();
  const [visible, setVisible] = useState(false);
  if (role !== 'admin') return acciones;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" leftIcon={CalendarRange} aria-expanded={visible} onClick={() => setVisible(!visible)}>
          {visible ? 'Ocultar matriz' : 'Matriz de rotación'}
        </Button>
        {acciones}
      </div>
      {visible && <EditorRotacion alGuardar={alGuardar} />}
    </div>
  );
}

function EditorRotacion({ alGuardar }) {
  const toast = useToast();
  const [plan, setPlan] = useState(planInicial);
  const [registro, setRegistro] = useState(null);
  const [guardada, setGuardada] = useState(() => leerRotacion(null));
  const [personal, setPersonal] = useState([]);
  const [turnos, setTurnos] = useState([]);
  const [permisos, setPermisos] = useState([]);
  const [estado, setEstado] = useState('cargando');

  useEffect(() => {
    let vigente = true;
    Promise.all([
      listar('ajustes_sistema', { select: 'id,valor,updated_at', filtros: { clave: CLAVE_ROTACION } }),
      listar(TABLAS.escoltas, { select: 'id,nombres,apellidos,estado', ordenarPor: 'nombres' }),
      listar(TABLAS.turnos, { select: 'id,nombre', ordenarPor: 'nombre' }),
      listar(TABLAS.permisos, { select: 'escolta_id,fecha_inicio,fecha_fin,estado', filtros: { estado: 'aprobado' }, ordenarPor: 'fecha_inicio', ascendente: false }),
    ]).then(([filas, personas, horarios, ausencias]) => {
      if (!vigente) return;
      if (filas[0]) {
        const guardado = leerRotacion(filas[0].valor);
        setGuardada(guardado);
        setPlan(guardado.borrador || guardado.activa || planInicial());
        setRegistro(filas[0]);
      }
      setPersonal(personas);
      setTurnos(horarios);
      setPermisos(ausencias);
      setEstado('listo');
    }).catch(() => { if (vigente) setEstado('error'); });
    return () => { vigente = false; };
  }, []);

  const activos = personal.filter(({ estado: estadoPersona }) => estadoPersona === 'activo');
  const grupos = plan.grupos;
  const minimos = useMemo(() => ({
    ...Object.fromEntries(plan.grupos.filter((g) => g.turno && g.miembros.length).map((g) => [g.turno, 1])),
    ...plan.minimos,
  }), [plan.grupos, plan.minimos]);
  const dias = useMemo(() => calcularRotacion({ ...plan, minimos }, personal, permisos), [plan, minimos, personal, permisos]);
  const diasConFaltantes = dias.filter(({ turnos: cobertura }) => cobertura.some((t) => t.presentes < t.minimo));
  const turnoValido = grupos.every((g) => !g.miembros.length || turnos.some((t) => t.id === g.turno));
  const minimosValidos = turnos.every(({ id }) => Number.isInteger(Number(minimos[id] ?? 0))
    && Number(minimos[id] ?? 0) >= 0 && Number(minimos[id] ?? 0) <= 999);
  const desfasesValidos = grupos.every((g) => Number.isInteger(Number(g.desfase)) && Number(g.desfase) >= 0 && Number(g.desfase) < dias.length);
  const turnosSinMinimo = turnos.filter(({ id }) => grupos.some((g) => g.turno === id && g.miembros.length)
    && !(Number(minimos[id]) > 0));
  const aviso = !dias.length ? `Indica una fecha y duración válida. El ciclo admite hasta ${MAX_CICLO} días.`
    : !grupos.some((g) => g.miembros.some((id) => activos.some((p) => p.id === id))) ? 'Agrega un grupo y asígnale personal activo.'
    : !turnoValido ? 'Selecciona el turno de cada grupo con integrantes.'
    : !desfasesValidos ? 'El inicio de descanso debe estar dentro del ciclo.'
    : !minimosValidos ? 'El mínimo de cada turno debe ser un número entero entre 0 y 999.'
    : turnosSinMinimo.length ? `Indica un mínimo de al menos 1 en: ${turnosSinMinimo.map(({ nombre }) => nombre).join(', ')}.`
    : diasConFaltantes.length ? `Ajusta los grupos o escalona sus descansos. Faltan escoltas en ${diasConFaltantes.length} días del ciclo.` : '';

  const cambiar = (campo, valor) => setPlan((actual) => ({ ...actual, [campo]: valor }));
  const editarGrupo = (id, cambio) => setPlan((actual) => ({
    ...actual, grupos: actual.grupos.map((g) => g.id === id ? { ...g, ...cambio } : g),
  }));
  const mover = (personaId, destino) => {
    if (!activos.some(({ id }) => id === personaId)) return;
    setPlan((actual) => ({
      ...actual,
      grupos: actual.grupos.map((g) => ({
        ...g,
        miembros: [...g.miembros.filter((id) => id !== personaId), ...(g.id === destino ? [personaId] : [])],
      })),
    }));
  };

  const guardar = async (comoBorrador = false) => {
    if (estado !== 'listo' || (!comoBorrador && aviso)) return;
    setEstado('guardando');
    try {
      const tabla = supabase.from('ajustes_sistema');
      const propuesta = { ...plan, minimos };
      const siguiente = comoBorrador
        ? { activa: guardada.activa, borrador: propuesta }
        : { activa: propuesta, borrador: null };
      const valor = JSON.stringify({ version: 2, ...siguiente });
      const consulta = registro
        ? tabla.update({ valor }).eq('id', registro.id).eq('updated_at', registro.updated_at)
        : tabla.insert({ clave: CLAVE_ROTACION, valor, categoria: 'operaciones', publico: false, editable: false });
      const { data, error } = await consulta.select('id,updated_at').maybeSingle();
      if (error) throw error;
      if (!data) throw Error('El plan cambió en otra sesión. Vuelve a abrir la matriz.');
      setRegistro(data);
      setGuardada(siguiente);
      if (!comoBorrador) alGuardar?.(siguiente.activa);
      toast.success(comoBorrador ? 'Borrador guardado' : 'Rotación activada');
    } catch (error) {
      toast.error('No se pudo guardar la rotación', error.code === '23505'
        ? 'El plan ya fue creado en otra sesión. Vuelve a abrir la matriz.' : error.message);
    } finally {
      setEstado('listo');
    }
  };

  if (estado === 'cargando' || estado === 'error') {
    return <Card title="Matriz de rotación"><p role="status">{estado === 'cargando'
      ? 'Cargando la rotación…' : 'No se pudo cargar la rotación. Cierra y vuelve a abrir la matriz.'}</p></Card>;
  }

  return (
    <Card title="Matriz de rotación" subtitle="Planifica los descansos por grupo y revisa la cobertura de cada turno.">
      <fieldset disabled={estado === 'guardando'} className="min-w-0 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 pb-4">
          <Button leftIcon={Save} disabled={Boolean(aviso)} loading={estado === 'guardando'} onClick={() => guardar()}>
            Activar rotación
          </Button>
          <Button variant="outline" disabled={estado === 'guardando'} onClick={() => guardar(true)}>
            Guardar borrador
          </Button>
          {guardada.borrador && <span className="text-sm text-slate-400">Hay un borrador guardado</span>}
          {aviso && <p role="status" className="w-full text-sm">{aviso}</p>}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label="Inicio del ciclo" type="date" value={plan.inicio} onChange={(e) => cambiar('inicio', e.target.value)} />
          <Input label="Días de trabajo" type="number" min="1" max={MAX_CICLO - 1} value={plan.trabajo} onChange={(e) => cambiar('trabajo', e.target.value)} />
          <Input label="Días de descanso" type="number" min="1" max={MAX_CICLO - 1} value={plan.descanso} onChange={(e) => cambiar('descanso', e.target.value)} />
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">Cobertura mínima por turno</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {turnos.map((turno) => <Input key={turno.id} label={turno.nombre} type="number" min="0" max="999"
              value={minimos[turno.id] ?? 0}
              onChange={(e) => cambiar('minimos', { ...plan.minimos, [turno.id]: e.target.value })} />)}
            {!turnos.length && <p>Registra turnos para configurar la cobertura.</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">Arrastra al escolta a su grupo o selecciónalo en la lista.</p>
          <Button variant="outline" size="sm" leftIcon={Plus} disabled={grupos.length >= 20}
            onClick={() => cambiar('grupos', [...grupos, { id: crypto.randomUUID(), nombre: `GRUPO ${grupos.length + 1}`, turno: '', desfase: 0, miembros: [] }])}>Añadir grupo</Button>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {[{ id: '', nombre: 'Sin grupo' }, ...grupos].map((grupo) => {
            const miembros = activos.filter(({ id }) => grupo.id ? grupo.miembros.includes(id) : !grupos.some((g) => g.miembros.includes(id)));
            return (
              <div key={grupo.id} className="min-w-0 space-y-3 rounded-xl border border-slate-700 p-3"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); mover(e.dataTransfer.getData('text/plain'), grupo.id); }}>
                {grupo.id ? (
                  <div className="space-y-2">
                    <Input label="Nombre del grupo" maxLength={40} value={grupo.nombre} onChange={(e) => editarGrupo(grupo.id, { nombre: e.target.value })} />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Select label="Turno" value={grupo.turno} onChange={(e) => editarGrupo(grupo.id, { turno: e.target.value })}>
                        <option value="">Selecciona un turno</option>
                        {turnos.map((t) => <option value={t.id} key={t.id}>{t.nombre}</option>)}
                      </Select>
                      <Input label="Primer día libre del ciclo" type="number" min="1" max={dias.length || MAX_CICLO}
                        value={Number(grupo.desfase) + 1} onChange={(e) => editarGrupo(grupo.id, { desfase: Number(e.target.value) - 1 })} />
                    </div>
                    {!miembros.length && <Button size="sm" variant="outline"
                      onClick={() => cambiar('grupos', grupos.filter(({ id }) => id !== grupo.id))}>Quitar grupo</Button>}
                  </div>
                ) : <strong className="block text-sm">Sin grupo</strong>}
                {miembros.map((persona) => (
                  <div key={persona.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', persona.id)}
                    className="flex cursor-grab flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700 p-2 text-sm">
                    <span>{nombreCompleto(persona)}</span>
                    <select aria-label={`Mover a ${nombreCompleto(persona)}`} value={grupo.id}
                      onChange={(e) => mover(persona.id, e.target.value)} className="max-w-full rounded border border-slate-700 bg-slate-900 p-1">
                      <option value="">Sin grupo</option>
                      {grupos.map((g) => <option key={g.id} value={g.id}>{g.nombre || 'Grupo sin nombre'}</option>)}
                    </select>
                  </div>
                ))}
                {!miembros.length && <p className="text-xs">Sin integrantes</p>}
              </div>
            );
          })}
        </div>
        {dias.length > 0 && grupos.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-700" tabIndex={0} aria-label="Matriz de cobertura diaria">
            <table className="w-full text-center text-sm">
              <thead><tr><th className="whitespace-nowrap p-2 text-left">Fecha</th>
                {grupos.map((g) => <th key={g.id} className="min-w-24 p-2">{g.nombre}</th>)}
                {dias[0].turnos.map((t) => <th key={t.id} className="min-w-24 p-2">{turnos.find(({ id }) => id === t.id)?.nombre || 'Turno'}</th>)}
              </tr></thead>
              <tbody>{dias.map(({ fecha, estados, turnos: cobertura }) => (
                <tr key={fecha} className="border-t border-slate-700">
                  <th scope="row" className="whitespace-nowrap p-2 text-left font-normal"><time dateTime={fecha}>{fecha.slice(8)}/{fecha.slice(5, 7)}</time></th>
                  {estados.map((g, i) => <td key={grupos[i].id} className={`p-2 ${g.libre ? 'text-emerald-300' : 'text-amber-300'}`}>{g.libre ? 'Libre' : `Trabajan ${g.presentes}`}</td>)}
                  {cobertura.map((t) => <td key={t.id} className={`p-2 font-bold ${t.presentes < t.minimo ? 'text-rose-400' : 'text-emerald-300'}`}>
                    {t.presentes}/{t.minimo}{t.presentes < t.minimo ? ' · Falta' : ''}
                  </td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </fieldset>
    </Card>
  );
}

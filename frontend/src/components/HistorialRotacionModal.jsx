import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Filter, History, Search } from 'lucide-react';
import DataTable from './DataTable.jsx';
import ReporteModulo from './ReporteModulo.jsx';
import { Badge, Button, Input, Modal, Select, useToast } from './ui.jsx';
import { apiFetch } from '../lib/api.js';

function fmtFecha(iso) {
  const s = String(iso || '').slice(0, 10);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : (s || '—');
}

export default function HistorialRotacionModal({ open, onClose }) {
  const toast = useToast();
  const [cargando, setCargando] = useState(false);
  const [registros, setRegistros] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [filtroPersonal, setFiltroPersonal] = useState('todos');
  const [filtroTipo, setFiltroTipo] = useState('todos');
  const [filtroDestino, setFiltroDestino] = useState('todos');
  const [filtroMotivo, setFiltroMotivo] = useState('todos');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  useEffect(() => {
    if (!open) return;
    let vigente = true;
    setCargando(true);
    apiFetch('/escoltas/rotaciones')
      .then((data) => {
        if (vigente) setRegistros(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (vigente) toast.error(err?.message || 'No se pudo cargar el histórico de rotación.');
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => { vigente = false; };
  }, [open, toast]);

  const opcionesPersonal = useMemo(() => {
    const nombres = [...new Set(registros.map((r) => r.escolta_nombre).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    return [{ value: 'todos', label: 'Todo el personal' }, ...nombres.map((n) => ({ value: n, label: n }))];
  }, [registros]);

  const opcionesDestino = useMemo(() => {
    const grupos = [...new Set(registros.map((r) => r.grupo_destino).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    return [{ value: 'todos', label: 'Todos los destinos' }, ...grupos.map((g) => ({ value: g, label: g }))];
  }, [registros]);

  const opcionesMotivo = useMemo(() => {
    const motivos = [...new Set(registros.map((r) => r.motivo).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    return [{ value: 'todos', label: 'Todos los motivos' }, ...motivos.map((m) => ({ value: m, label: m }))];
  }, [registros]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLocaleLowerCase('es');
    return registros.filter((r) => {
      if (filtroPersonal !== 'todos' && r.escolta_nombre !== filtroPersonal) return false;
      if (filtroTipo !== 'todos' && r.tipo !== filtroTipo) return false;
      if (filtroDestino !== 'todos' && r.grupo_destino !== filtroDestino) return false;
      if (filtroMotivo !== 'todos' && r.motivo !== filtroMotivo) return false;
      const fecha = String(r.fecha_efectiva || r.fecha_registro || '').slice(0, 10);
      if (desde && fecha < desde) return false;
      if (hasta && fecha > hasta) return false;
      if (q) {
        const texto = [r.escolta_nombre, r.codigo, r.cedula, r.grupo_origen, r.grupo_destino, r.motivo, r.detalle, r.usuario_nombre]
          .filter(Boolean)
          .join(' ')
          .toLocaleLowerCase('es');
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [registros, busqueda, filtroPersonal, filtroTipo, filtroDestino, filtroMotivo, desde, hasta]);

  const limpiarFiltros = () => {
    setBusqueda('');
    setFiltroPersonal('todos');
    setFiltroTipo('todos');
    setFiltroDestino('todos');
    setFiltroMotivo('todos');
    setDesde('');
    setHasta('');
  };

  const columnasReporte = ['Fecha', 'Personal', 'Código', 'Tipo', 'Origen', 'Destino', 'Motivo', 'Detalle', 'Registrado por'];
  const filasReporte = useMemo(
    () => filtrados.map((r) => [
      String(r.fecha_efectiva || r.fecha_registro || '').slice(0, 10),
      r.escolta_nombre,
      r.codigo || '—',
      r.tipo === 'rotacion_turno' ? 'Rotación de turno' : 'Cambio de grupo',
      r.grupo_origen || '—',
      r.grupo_destino || '—',
      r.motivo,
      r.detalle || '—',
      r.usuario_nombre || 'Sistema',
    ]),
    [filtrados],
  );

  const columnasTabla = [
    {
      key: 'fecha_efectiva',
      label: 'Fecha',
      render: (r) => <span className="whitespace-nowrap text-xs font-semibold text-slate-200">{fmtFecha(r.fecha_efectiva || r.fecha_registro)}</span>,
    },
    {
      key: 'escolta_nombre',
      label: 'Personal',
      primary: true,
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-100">{r.escolta_nombre}</p>
          {(r.codigo || r.cedula) && (
            <p className="text-xs text-slate-400">{[r.codigo, r.cedula ? `C.I. ${r.cedula}` : ''].filter(Boolean).join(' · ')}</p>
          )}
        </div>
      ),
    },
    {
      key: 'tipo',
      label: 'Tipo',
      render: (r) => (
        <Badge tone={r.tipo === 'rotacion_turno' ? 'naranja' : 'azul'}>
          {r.tipo === 'rotacion_turno' ? 'Rotación de turno' : 'Cambio de grupo'}
        </Badge>
      ),
    },
    {
      key: 'movimiento',
      label: 'Movimiento',
      render: (r) => (
        <span className="inline-flex flex-wrap items-center gap-1.5 text-xs">
          <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">{r.grupo_origen || '—'}</span>
          <ArrowRight className="h-3 w-3 text-[#ff8a00]" aria-hidden="true" />
          <span className="rounded bg-[#ff8a00]/15 px-2 py-0.5 font-semibold text-[#ffd07a]">{r.grupo_destino || '—'}</span>
        </span>
      ),
    },
    {
      key: 'motivo',
      label: 'Motivo y detalle',
      render: (r) => (
        <div className="max-w-xs">
          <p className="text-sm font-medium text-slate-100">{r.motivo}</p>
          {r.detalle && <p className="text-xs text-slate-400">{r.detalle}</p>}
        </div>
      ),
    },
    {
      key: 'usuario_nombre',
      label: 'Responsable',
      render: (r) => <span className="text-xs text-slate-400">{r.usuario_nombre || 'Sistema'}</span>,
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Histórico de Rotación y Cambios de Personal"
      size="xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-xs text-slate-400">
            <History className="h-4 w-4 text-[#ff8a00]" aria-hidden="true" />
            {filtrados.length} de {registros.length} movimiento(s) · Exportable en PDF, Excel, CSV y WhatsApp
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={limpiarFiltros}>
              Limpiar filtros
            </Button>
            <ReporteModulo
              titulo="Histórico de cambios y rotaciones de personal"
              archivo="historico-rotacion-personal"
              columnas={columnasReporte}
              filas={filasReporte}
              deshabilitado={cargando}
            />
          </div>
        </div>

        <div className="grid gap-3 rounded-xl border border-slate-700/70 bg-slate-900/60 p-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <label className="mb-1 block text-xs font-semibold text-slate-300">Buscar</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Nombre, motivo, grupo…"
                className="min-h-10 w-full rounded-xl border border-slate-700 bg-slate-900 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#ff8a00] focus:outline-none"
              />
            </div>
          </div>
          <Select label="Personal" value={filtroPersonal} onChange={(e) => setFiltroPersonal(e.target.value)} options={opcionesPersonal} />
          <Select
            label="Tipo de movimiento"
            value={filtroTipo}
            onChange={(e) => setFiltroTipo(e.target.value)}
            options={[
              { value: 'todos', label: 'Todos los tipos' },
              { value: 'cambio_grupo', label: 'Cambio de grupo' },
              { value: 'rotacion_turno', label: 'Rotación de turno' },
            ]}
          />
          <Select label="Grupo destino" value={filtroDestino} onChange={(e) => setFiltroDestino(e.target.value)} options={opcionesDestino} />
          <Select label="Motivo" value={filtroMotivo} onChange={(e) => setFiltroMotivo(e.target.value)} options={opcionesMotivo} />
          <div className="grid grid-cols-2 gap-2">
            <Input label="Desde" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
            <Input label="Hasta" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
          </div>
        </div>

        <DataTable
          columns={columnasTabla}
          data={filtrados}
          loading={cargando}
          emptyTitle="Sin movimientos registrados"
          emptyDescription="Cuando cambies un integrante de grupo o registres una rotación con su motivo aparecerá aquí."
          emptyIcon={Filter}
        />
      </div>
    </Modal>
  );
}

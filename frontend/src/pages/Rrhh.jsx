import { supabase } from '../lib/supabase.js';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { reporteRrhh } from '../reportes/fuentesReportes.js';
import { catalogoEquipos } from '../lib/equipos.js';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import VistaPreviaPdf from "../components/VistaPreviaPdf.jsx";
import ReporteModulo from "../components/ReporteModulo.jsx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  Clock,
  Coins,
  Download,
  FileText,
  History,
  Plus,
  QrCode,
  Search,
  TrendingUp,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  HelpTip,
  Input,
  Modal,
  Select,
  useToast,
} from '../components/ui.jsx';
import DataTable from '../components/DataTable.jsx';
import { api, apiFetch } from '../lib/api.js';
import { categoriaEquipo, formatoDinero, formatoFecha, listar, nombreCompleto, TABLAS } from '../lib/data.js';

const FORM_PERSONAL_INICIAL = {
  empresa: 'ESC',
  ficha_nro: '',
  nombre: '',
  apellido: '',
  cedula: '',
  rif: '',
  cargo: 'Escolta de Seguridad',
  departamento: 'Operaciones',
  sueldo_base: 350,
  moneda_sueldo: 'USD',
  telefono: '',
  correo: '',
  direccion: '',
  activo: true,
};

export default function Rrhh({ soloPersonal = false }) {
  const lite = useOutletContext()?.modoInterfaz === 'lite';
  const cargarReporte = useMemo(() => reporteRrhh(soloPersonal), [soloPersonal]);
  const toast = useToast();
  const navegar = useNavigate();
  const ultimaCarga = useRef(0);
  const [sesionExpirada, setSesionExpirada] = useState(false);
  const [empresaFiltro, setEmpresaFiltro] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [personal, setPersonal] = useState([]);
  const [anticipos, setAnticipos] = useState([]);
  const [exportandoAnticipos, setExportandoAnticipos] = useState(false);
  const [documentoPdf, setDocumentoPdf] = useState(null);
  const [cargando, setCargando] = useState(true);

  // Modales
  const [modalPersonalAbierto, setModalPersonalAbierto] = useState(false);
  const [formPersonal, setFormPersonal] = useState(FORM_PERSONAL_INICIAL);
  const [editandoPersonalId, setEditandoPersonalId] = useState(null);

  const [modalSueldoAbierto, setModalSueldoAbierto] = useState(false);
  const [sueldoTarget, setSueldoTarget] = useState(null);
  const [formSueldo, setFormSueldo] = useState({ nuevo_sueldo: '', motivo: '' });

  const [guardandoAnticipo, setGuardandoAnticipo] = useState(false);
  const [modalAnticipoAbierto, setModalAnticipoAbierto] = useState(false);
  const [formAnticipo, setFormAnticipo] = useState({
    escolta_id: '',
    tipo: 'anticipo',
    monto_total: '',
    cuotas: 1,
    motivo: '',
  });

  const [errorAnticipos, setErrorAnticipos] = useState('');
  const [personalOperativo, setPersonalOperativo] = useState([]);
  const [equiposGuardados, setEquiposGuardados] = useState([]);
  const [equipo, setEquipo] = useState('todos');
  const [errorDestinatarios, setErrorDestinatarios] = useState('');
  const equipos = useMemo(() => catalogoEquipos(equiposGuardados), [equiposGuardados]);
  const cargarDatos = useCallback(async () => {
    const carga = ++ultimaCarga.current;
    setCargando(true);
    setSesionExpirada(false);
    try {
      if (soloPersonal) {
        const fichas = await api.listarPersonal({ empresa: empresaFiltro || undefined, q: busqueda || undefined });
        if (carga === ultimaCarga.current) setPersonal(fichas || []);
        return;
      }
      const [resPersonal, resAnticipos, resEquipos] = await Promise.allSettled([
        listar(TABLAS.escoltas, { select: 'id,nombres,apellidos,cedula,codigo,notas', ordenarPor: 'nombres' }),
        api.listarAnticipos(),
        apiFetch('/escoltas/categorias'),
      ]);
      if (carga !== ultimaCarga.current) return;
      if ([resPersonal, resAnticipos, resEquipos].some((r) => r.status === 'rejected' && r.reason?.code === 'SESION_EXPIRADA')) {
        setSesionExpirada(true);
        setErrorAnticipos('');
        return;
      }
      if (resPersonal.status === 'fulfilled') {
        setPersonalOperativo(resPersonal.value.filter((p) => p.cedula?.trim() && !p.notas?.includes('[PAPELERA:true]')));
        setErrorDestinatarios('');
      } else {
        setErrorDestinatarios(resPersonal.reason?.message || 'Consulta fallida.');
        toast.error('No se pudo cargar la lista de Personal', resPersonal.reason?.message);
      }
      if (resEquipos.status === 'fulfilled') setEquiposGuardados(resEquipos.value);
      else toast.error('No se pudieron cargar los equipos', resEquipos.reason?.message);
      if (resAnticipos.status === 'fulfilled') {
        setAnticipos(resAnticipos.value || []);
        setErrorAnticipos('');
      } else {
        setErrorAnticipos(resAnticipos.reason?.message || 'Consulta fallida.');
        toast.error('No se pudieron cargar los anticipos', resAnticipos.reason?.message);
      }
    } catch (err) {
      if (carga !== ultimaCarga.current) return;
      if (err?.code === 'SESION_EXPIRADA') setSesionExpirada(true);
      else toast.error('Error al cargar datos de RRHH: ' + (err.message || 'Error de conexión'));
    } finally {
      if (carga === ultimaCarga.current) setCargando(false);
    }
  }, [empresaFiltro, busqueda, soloPersonal, toast]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  useRealtimeRecarga(cargarDatos, { tablas: ['personal', 'escoltas', 'ajustes_sistema', 'personal_sueldos', 'personal_cargos', 'anticipos_prestamos', 'rrhh_eventos', 'rrhh_descansos'] });

  const volverAIniciarSesion = async () => {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      toast.error('No se pudo cerrar esta sesión', error.message);
      return;
    }
    navegar('/login', { replace: true });
  };

  // Manejadores
  const handleGuardarPersonal = async (e) => {
    e.preventDefault();
    try {
      if (editandoPersonalId) {
        await api.actualizarPersonal(editandoPersonalId, formPersonal);
        toast.success('Ficha de personal actualizada');
      } else {
        await api.crearPersonal(formPersonal);
        toast.success('Nueva ficha de personal creada');
      }
      setModalPersonalAbierto(false);
      setEditandoPersonalId(null);
      setFormPersonal(FORM_PERSONAL_INICIAL);
      cargarDatos();
    } catch (err) {
      toast.error(err.message || 'Error al guardar personal');
    }
  };

  const handleCambiarSueldo = async (e) => {
    e.preventDefault();
    if (!sueldoTarget) return;
    try {
      await api.cambiarSueldoPersonal(sueldoTarget.id, formSueldo);
      toast.success('Sueldo actualizado con registro histórico');
      setModalSueldoAbierto(false);
      setSueldoTarget(null);
      setFormSueldo({ nuevo_sueldo: '', motivo: '' });
      cargarDatos();
    } catch (err) {
      toast.error(err.message || 'Error al actualizar sueldo');
    }
  };

  const prepararPdfAnticipos = async (registros, individual = false) => {
    setExportandoAnticipos(true);
    try {
      const { construirAnticiposPdf } = await import('../lib/anticiposPdf.js');
      const porId = new Map(personal.map((persona) => [persona.id, persona]));
      const datos = registros.map((registro) => ({
        ...registro,
        personal: registro.personal ?? porId.get(registro.personal_id),
      }));
      return await construirAnticiposPdf(datos, { individual });
    } finally {
      setExportandoAnticipos(false);
    }
  };

  const verFichaAnticipo = async (registro) => {
    try {
      const pdf = await prepararPdfAnticipos([registro], true);
      setDocumentoPdf({ pdf, archivo: 'escoltas-estado-cuenta-prestamo.pdf' });
    } catch (error) {
      toast.error(error.message || 'No se pudo preparar el PDF.');
    }
  };

  const verConsolidadoAnticipos = async () => {
    try {
      const pdf = await prepararPdfAnticipos(anticipos, false);
      setDocumentoPdf({ pdf, archivo: 'escoltas-prestamos-consolidado.pdf' });
    } catch (error) {
      toast.error(error.message || 'No se pudo preparar el consolidado PDF.');
    }
  };

  const destinatarios = personalOperativo.filter((p) => equipo === 'todos' || categoriaEquipo(p) === equipo);
  const destinatarioValido = !errorDestinatarios && destinatarios.some(({ id }) => id === formAnticipo.escolta_id);
  const handleGuardarAnticipo = async (e) => {
    e.preventDefault();
    if (cargando || guardandoAnticipo || !destinatarioValido) return;
    setGuardandoAnticipo(true);
    try {
      await api.crearAnticipo(formAnticipo);
      toast.success('Anticipo/Préstamo registrado');
      setModalAnticipoAbierto(false);
      setFormAnticipo({ escolta_id: '', tipo: 'anticipo', monto_total: '', cuotas: 1, motivo: '' });
      cargarDatos();
    } catch (err) {
      toast.error(err.message || 'Error al registrar anticipo');
    } finally {
      setGuardandoAnticipo(false);
    }
  };

  const personalFiltrado = useMemo(() => {
    return personal.filter((p) => {
      if (empresaFiltro && p.empresa !== empresaFiltro) return false;
      if (!busqueda) return true;
      const b = busqueda.toLowerCase();
      return (
        p.nombre?.toLowerCase().includes(b) ||
        p.apellido?.toLowerCase().includes(b) ||
        p.cedula?.toLowerCase().includes(b) ||
        p.ficha_nro?.toLowerCase().includes(b) ||
        p.cargo?.toLowerCase().includes(b)
      );
    });
  }, [personal, empresaFiltro, busqueda]);

  const columnasPersonal = [
    {
      encabezado: 'Ficha / Persona',
      clave: 'persona',
      render: (fila) => (
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold text-brand-400 bg-brand-950/60 px-1.5 py-0.5 rounded border border-brand-800/40">
              {fila.ficha_nro || 'S/F'}
            </span>
            <span className="font-semibold text-slate-100">{fila.nombre} {fila.apellido}</span>
          </div>
          <div className="text-xs text-slate-400 mt-0.5">
            C.I: {fila.cedula || 'N/A'} · {fila.empresa || 'ESC'}
          </div>
        </div>
      ),
    },
    {
      encabezado: 'Cargo / Departamento',
      clave: 'cargo',
      render: (fila) => (
        <div>
          <div className="text-sm font-medium text-slate-200">{fila.cargo || 'Sin cargo'}</div>
          <div className="text-xs text-slate-400">{fila.departamento || 'Operaciones'}</div>
        </div>
      ),
    },
    {
      encabezado: 'Sueldo Base',
      clave: 'sueldo',
      render: (fila) => (
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-sm font-semibold text-emerald-400">
            {formatoDinero(fila.sueldo_base || 0)} <span className="text-xs text-slate-400">USD</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setSueldoTarget(fila);
              setFormSueldo({ nuevo_sueldo: fila.sueldo_base || '', motivo: '' });
              setModalSueldoAbierto(true);
            }}
            className="text-xs text-brand-400 hover:text-brand-300 underline font-medium"
          >
            Ajustar
          </button>
        </div>
      ),
    },
    {
      encabezado: 'Contacto',
      clave: 'contacto',
      render: (fila) => (
        <div className="text-xs text-slate-300">
          <div>{fila.telefono || 'Sin teléfono'}</div>
          <div className="text-slate-400 truncate max-w-[150px]">{fila.correo || '—'}</div>
        </div>
      ),
    },
    {
      encabezado: 'Estado',
      clave: 'estado',
      render: (fila) => (
        <Badge tone={fila.activo ? 'verde' : 'gris'}>
          {fila.activo ? 'Activo' : 'Inactivo'}
        </Badge>
      ),
    },
    {
      encabezado: 'Acciones',
      clave: 'acciones',
      render: (fila) => (
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setEditandoPersonalId(fila.id);
              setFormPersonal({ ...FORM_PERSONAL_INICIAL, ...fila });
              setModalPersonalAbierto(true);
            }}
          >
            Editar
          </Button>
        </div>
      ),
    },
  ];

  if (sesionExpirada) return (
    <Card title={soloPersonal ? 'Recursos Humanos' : 'Anticipos y préstamos'}>
      <div role="alert" className="space-y-3 text-sm">
        <p>Tu sesión venció. Vuelve a iniciar sesión para consultar los datos.</p>
        <Button size="sm" onClick={volverAIniciarSesion}>Volver a iniciar sesión</Button>
      </div>
    </Card>
  );

  return (
    <div className="space-y-6">
      <VistaPreviaPdf documento={documentoPdf} onClose={() => setDocumentoPdf(null)} />
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {soloPersonal ? <h1 className="text-2xl font-bold">Fichas administrativas</h1> : <h2 className="text-xl font-bold">Préstamos y anticipos</h2>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!lite && <ReporteModulo archivo={soloPersonal ? 'fichas-administrativas' : 'anticipos-prestamos'}
            cargarAmbitos={cargarReporte} />}
          {soloPersonal && (
          <Button
            variant="primary"
            leftIcon={UserPlus}
            onClick={() => {
              setEditandoPersonalId(null);
              setFormPersonal(FORM_PERSONAL_INICIAL);
              setModalPersonalAbierto(true);
            }}
          >
            Nuevo Personal
          </Button>
        )}
        {!soloPersonal && (
          <Button
            variant="primary"
            leftIcon={Plus}
            disabled={cargando || Boolean(errorDestinatarios) || !personalOperativo.length}
            onClick={() => { setEquipo('todos'); setModalAnticipoAbierto(true); }}
          >
            Registrar préstamo o anticipo
          </Button>
        )}
        </div>
      </div>
      {!soloPersonal && !cargando && (errorDestinatarios || !personalOperativo.length) && (
        <p className="rounded-xl border border-slate-700 p-3 text-sm text-slate-300">
          {errorDestinatarios ? 'No se pudo cargar la lista de Personal.' : 'No hay integrantes de Personal con cédula registrada.'}
        </p>
      )}

      {/* Fichas administrativas, desde Personal */}
      {soloPersonal && (
        <Card bodyClassName="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
            <div className="relative w-full sm:max-w-lg">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input
                type="search"
                aria-label="Buscar fichas administrativas"
                className="pl-10"
                placeholder="Nombre, cédula, ficha o cargo"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>
            <div className="w-full sm:w-auto sm:shrink-0">
              <Select
                aria-label="Filtrar por empresa"
                value={empresaFiltro}
                onChange={(e) => setEmpresaFiltro(e.target.value)}
                options={[
                  { value: '', label: 'Todas las empresas' },
                  { value: 'ESC', label: 'ESC · Escoltas' },
                  { value: 'MTO', label: 'MTO · Transporte' },
                ]}
              />
            </div>
          </div>

          <DataTable
            columnas={columnasPersonal}
            filas={personalFiltrado}
            cargando={cargando}
            mensajeVacio="No se encontraron trabajadores en este criterio."
          />
        </Card>
      )}

      {/* PESTAÑA 2: ANTICIPOS Y PRÉSTAMOS */}
      {!soloPersonal && (
        <Card bodyClassName="space-y-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-100">Préstamos y anticipos</h2>
            {!lite && <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={FileText}
              disabled={exportandoAnticipos || anticipos.length === 0}
              onClick={verConsolidadoAnticipos}
            >
              Consolidado PDF
            </Button>}
          </div>

          {lite ? (
            anticipos.length ? <ul className="divide-y divide-slate-800">
              {anticipos.map((ant) => (
                <li key={ant.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="break-words font-medium">{ant.personal?.nombre} {ant.personal?.apellido}</p>
                    <p className="text-sm capitalize text-slate-400">{ant.tipo} · {ant.estado}</p>
                    <p className="text-sm text-amber-300">Saldo pendiente: {formatoDinero(ant.saldo_pendiente)} USD</p>
                  </div>
                  <Button type="button" size="sm" variant="outline" leftIcon={Download}
                    disabled={exportandoAnticipos} onClick={() => verFichaAnticipo(ant)}>Ficha PDF</Button>
                </li>
              ))}
            </ul> : <p role={errorAnticipos ? 'alert' : 'status'} className="text-sm text-slate-400">
              {cargando ? 'Consultando anticipos…' : errorAnticipos
                ? `No se pudieron consultar los anticipos. ${errorAnticipos}`
                : 'No hay anticipos ni préstamos registrados.'}
            </p>
          ) : <div className="overflow-x-auto">
            <table className="w-full text-left text-sm text-slate-300">
              <thead className="bg-slate-800/80 text-xs uppercase text-slate-400 border-b border-slate-700">
                <tr>
                  <th className="py-3 px-4">Trabajador</th>
                  <th className="py-3 px-4">Tipo</th>
                  <th className="py-3 px-4">Monto Total</th>
                  <th className="py-3 px-4">Cuotas</th>
                  <th className="py-3 px-4">Saldo Pendiente</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {anticipos.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      {cargando ? 'Consultando anticipos…' : errorAnticipos
                        ? <span role="alert">No se pudieron consultar los anticipos. {errorAnticipos}</span>
                        : 'No hay anticipos ni préstamos registrados.'}
                    </td>
                  </tr>
                ) : (
                  anticipos.map((ant) => (
                    <tr key={ant.id} className="hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-medium text-slate-200">
                        {ant.personal?.nombre} {ant.personal?.apellido} ({ant.personal?.ficha_nro || 'S/F'})
                      </td>
                      <td className="py-3 px-4 capitalize">{ant.tipo}</td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-100">
                        {formatoDinero(ant.monto_total)} USD
                      </td>
                      <td className="py-3 px-4 font-mono">
                        {ant.cuotas} cuota(s) de {formatoDinero(ant.monto_cuota)} USD
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-amber-400">
                        {formatoDinero(ant.saldo_pendiente)} USD
                      </td>
                      <td className="py-3 px-4">
                        <Badge tone={ant.estado === 'activo' ? 'amarillo' : 'verde'}>
                          {ant.estado}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <Button type="button" size="sm" variant="outline" leftIcon={Download}
                          disabled={exportandoAnticipos} onClick={() => verFichaAnticipo(ant)}>
                          Ficha PDF
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>}
        </Card>
      )}

      {/* MODAL PERSONAL */}
      <Modal
        abierto={modalPersonalAbierto}
        alCerrar={() => setModalPersonalAbierto(false)}
        titulo={editandoPersonalId ? 'Editar Ficha de Personal' : 'Nueva Ficha de Personal'}
      >
        <form onSubmit={handleGuardarPersonal} className="space-y-4 text-slate-200">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Nombre" formato="nombre"
              required
              value={formPersonal.nombre}
              onChange={(e) => setFormPersonal({ ...formPersonal, nombre: e.target.value })}
            />
            <Input
              label="Apellido" formato="nombre"
              required
              value={formPersonal.apellido}
              onChange={(e) => setFormPersonal({ ...formPersonal, apellido: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Cédula" formato="cedula"
              required
              placeholder="12345678"
              value={formPersonal.cedula}
              onChange={(e) => setFormPersonal({ ...formPersonal, cedula: e.target.value })}
            />
            <Input
              label="Nº Ficha (Código)" maxLength={50}
              placeholder="001 o ESC-01"
              value={formPersonal.ficha_nro}
              onChange={(e) => setFormPersonal({ ...formPersonal, ficha_nro: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Empresa"
              value={formPersonal.empresa}
              onChange={(e) => setFormPersonal({ ...formPersonal, empresa: e.target.value })}
              options={[
                { value: 'ESC', label: 'ESC · Escoltas' },
                { value: 'MTO', label: 'MTO · Transporte' },
              ]}
            />
            <Input
              label="Cargo" maxLength={120}
              value={formPersonal.cargo}
              onChange={(e) => setFormPersonal({ ...formPersonal, cargo: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Sueldo Base Mensual (USD)"
              type="number"
              step="0.01"
              required
              value={formPersonal.sueldo_base}
              onChange={(e) => setFormPersonal({ ...formPersonal, sueldo_base: e.target.value })}
            />
            <Input
              label="Teléfono" type="tel"
              placeholder="+58 412..."
              value={formPersonal.telefono}
              onChange={(e) => setFormPersonal({ ...formPersonal, telefono: e.target.value })}
            />
          </div>

          <Input
            label="Correo Electrónico"
            type="email"
            value={formPersonal.correo}
            onChange={(e) => setFormPersonal({ ...formPersonal, correo: e.target.value })}
          />

          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" type="button" onClick={() => setModalPersonalAbierto(false)}>
              Cancelar
            </Button>
            <Button variant="primary" type="submit">
              Guardar Ficha
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL SUELDO */}
      <Modal
        abierto={modalSueldoAbierto}
        alCerrar={() => setModalSueldoAbierto(false)}
        titulo={`Ajuste Salarial · ${sueldoTarget?.nombre} ${sueldoTarget?.apellido}`}
      >
        <form onSubmit={handleCambiarSueldo} className="space-y-4 text-slate-200">
          <p className="text-xs text-slate-400">
            Sueldo actual: <strong className="text-slate-100">{formatoDinero(sueldoTarget?.sueldo_base || 0)} USD</strong>.
            Cada ajuste queda registrado en el histórico auditado.
          </p>
          <Input
            label="Nuevo Sueldo Base Mensual (USD)"
            type="number"
            step="0.01"
            required
            value={formSueldo.nuevo_sueldo}
            onChange={(e) => setFormSueldo({ ...formSueldo, nuevo_sueldo: e.target.value })}
          />
          <Input
            label="Motivo del Ajuste" maxLength={500}
            required
            placeholder="Aumento por desempeño, reestructuración, etc."
            value={formSueldo.motivo}
            onChange={(e) => setFormSueldo({ ...formSueldo, motivo: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" type="button" onClick={() => setModalSueldoAbierto(false)}>
              Cancelar
            </Button>
            <Button variant="primary" type="submit">
              Confirmar Sueldo
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL ANTICIPO */}
      <Modal
        abierto={modalAnticipoAbierto}
        alCerrar={() => { if (!guardandoAnticipo) setModalAnticipoAbierto(false); }}
        titulo="Registrar préstamo o anticipo"
      >
        <form onSubmit={handleGuardarAnticipo} className="space-y-4 text-slate-200">
          <Select label="Equipo" value={equipo} options={equipos.map(({ id, label }) => ({ value: id, label }))}
            onChange={(e) => {
              setEquipo(e.target.value);
              setFormAnticipo((actual) => ({ ...actual, escolta_id: '' }));
            }} />
          <Select
            label="Personal solicitante" buscable
            disabled={cargando || guardandoAnticipo || Boolean(errorDestinatarios) || !destinatarios.length}
            help={!cargando && !destinatarios.length ? 'No hay integrantes disponibles en este equipo.' : undefined}
            required
            value={formAnticipo.escolta_id}
            onChange={(e) => setFormAnticipo({ ...formAnticipo, escolta_id: e.target.value })}
            options={[
              { value: '', label: 'Seleccionar trabajador...' },
              ...destinatarios.map((p) => ({
                value: p.id,
                label: `${nombreCompleto(p)} · ${p.cedula} · ${p.codigo || 'Sin código'}`,
              })),
            ]}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Tipo"
              value={formAnticipo.tipo}
              onChange={(e) => setFormAnticipo({ ...formAnticipo, tipo: e.target.value })}
              options={[
                { value: 'anticipo', label: 'Anticipo' },
                { value: 'prestamo', label: 'Préstamo' },
              ]}
            />
            <Input
              label="Monto Total (USD)"
              type="number"
              step="0.01"
              required
              value={formAnticipo.monto_total}
              onChange={(e) => setFormAnticipo({ ...formAnticipo, monto_total: e.target.value })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Número de Cuotas" max={120} step="1"
              type="number"
              min="1"
              required
              value={formAnticipo.cuotas}
              onChange={(e) => setFormAnticipo({ ...formAnticipo, cuotas: e.target.value })}
            />
            <div className="flex flex-col justify-center rounded-xl border border-slate-700/80 bg-slate-900/60 px-3.5 py-2 text-xs">
              <span className="text-slate-400">Cuota estimada ($ USD)</span>
              <strong className="mt-0.5 font-mono text-base text-emerald-400">
                ${((Number(formAnticipo.monto_total) || 0) / Math.max(1, Number(formAnticipo.cuotas) || 1)).toFixed(2)} USD / cuota
              </strong>
            </div>
          </div>
          <Input
            label="Motivo del préstamo o anticipo"
            maxLength={500}
            required
            placeholder="Ej. Emergencia médica, adelanto de quincena, gastos familiares…"
            value={formAnticipo.motivo}
            onChange={(e) => setFormAnticipo({ ...formAnticipo, motivo: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" type="button" disabled={guardandoAnticipo} onClick={() => setModalAnticipoAbierto(false)}>
              Cancelar
            </Button>
            <Button variant="primary" type="submit" loading={guardandoAnticipo} disabled={cargando || !destinatarioValido}>
              Guardar
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

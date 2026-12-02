import Documentacion from '../components/Documentacion.jsx';
import DescargarRespaldo from '../components/DescargarRespaldo.jsx';
import { useOutletContext } from 'react-router-dom';
import { useRealtimeRecarga } from '../hooks/useRealtime.js';
import BotonRestablecerModulo from "../components/BotonRestablecerModulo.jsx";
import HistorialTasasModal from "../components/HistorialTasasModal.jsx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building,
  CheckCheck,
  Fingerprint,
  Globe,
  Info,
  LockKeyhole,
  Moon,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { Badge, Button, Card, HelpTip, Input, Modal, Select, useToast } from '../components/ui.jsx';
import HuellaModal from '../components/HuellaModal.jsx';
import { isWebAuthnSupported } from '../lib/webauthn.js';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';
import { cambiarSonido, cambiarTema, leerPreferencias } from '../lib/preferencias.js';

const PALETAS = [
  { id: 'grafito', label: 'Grafito Oscuro', desc: 'Negro grafito y gris metalizado, descansado para la vista', color: '#161b22' },
  { id: 'carbon', label: 'Carbón Profundo', desc: 'Negro carbón mate de alto contraste con acentos naranja', color: '#0d1117' },
  { id: 'noche', label: 'Noche Titanio', desc: 'Gris pizarra oscuro profundo con detalles dorados', color: '#1a1f26' },
];

export default function Ajustes() {
  const { user, profile, role, roleLabel } = useAuth();
  const { abrirCuenta } = useOutletContext() || {};
  const [vistaAjustes, setVistaAjustes] = useState("general");
  const puedeVerDocumentacion = ["admin", "supervisor"].includes(role);
  const toast = useToast();
  const [ajustes, setAjustes] = useState([]);
  const clavesEditadas = useRef(new Set());
  const [valores, setValores] = useState({});
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [tasasEnVivo, setTasasEnVivo] = useState(null);
  const [preferencias, setPreferencias] = useState(leerPreferencias);
  const [paletaSeleccionada, setPaletaSeleccionada] = useState(
    localStorage.getItem('escoltas_tema_paleta') || 'grafito'
  );
  const [modalFabrica, setModalFabrica] = useState(false);
  const [modalTasas, setModalTasas] = useState(false);
  const [textoConfirmacion, setTextoConfirmacion] = useState('');
  const [restableciendo, setRestableciendo] = useState(false);
  const [huellaOpen, setHuellaOpen] = useState(false);
  const soportaHuella = isWebAuthnSupported();

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const [datos, tasas] = await Promise.allSettled([
        api.listarAjustes(),
        api.obtenerTasas(),
      ]);

      if (datos.status === 'fulfilled') {
        const lista = datos.value || [];
        setAjustes(lista);
        setValores((actual) => Object.fromEntries(lista.map(({ clave, valor }) => [
          clave, clavesEditadas.current.has(clave) ? actual[clave]
            : clave === 'empresa_nombre' && /^golden touch 1127 c\.a\. \/ sistema de escoltas$/i.test(valor)
              ? 'Sistema de Escoltas' : valor ?? '',
        ])));
      }

      if (tasas.status === 'fulfilled' && tasas.value) {
        setTasasEnVivo(tasas.value);
      }
    } catch (err) {
      toast.error('Error al cargar configuración: ' + (err.message || 'Error'));
    } finally {
      setCargando(false);
    }
  }, [toast]);

  useEffect(() => {
    cargar();
    const paletaGuardada = localStorage.getItem('escoltas_tema_paleta') || 'grafito';
    document.documentElement.setAttribute('data-paleta', paletaGuardada);
  }, [cargar]);

  useRealtimeRecarga(cargar, { tablas: ['ajustes_sistema'], enabled: !guardando && !restableciendo });

  const handleChange = (clave, valor) => {
    clavesEditadas.current.add(clave);
    setValores((prev) => ({ ...prev, [clave]: valor }));
  };

  const ajustesEditables = useMemo(
    () => new Set(ajustes.filter(({ editable }) => editable === true).map(({ clave }) => clave)),
    [ajustes],
  );
  const puedeGuardar = (clave) => role === 'admin' && ajustesEditables.has(clave);
  const cambios = ajustes.filter(({ clave, valor }) =>
    puedeGuardar(clave) && String(valores[clave] ?? '') !== String(valor ?? ''),
  ).map(({ clave }) => ({ clave, valor: String(valores[clave] ?? '') }));

  const handleGuardar = async () => {
    if (!cambios.length || guardando) return;
    setGuardando(true);
    try {
      await api.guardarAjustes(cambios);
      cambios.forEach(({ clave }) => clavesEditadas.current.delete(clave));
      const guardados = new Map(cambios.map(({ clave, valor }) => [clave, valor]));
      setAjustes((prev) => prev.map((ajuste) =>
        guardados.has(ajuste.clave) ? { ...ajuste, valor: guardados.get(ajuste.clave) } : ajuste,
      ));
      localStorage.setItem('escoltas_tema_paleta', paletaSeleccionada);
      document.documentElement.setAttribute('data-paleta', paletaSeleccionada);
      toast.success('Configuración y preferencias de tema guardadas.');
    } catch (err) {
      toast.error(err.message || 'Error al guardar ajustes');
    } finally {
      setGuardando(false);
    }
  };

  const handleSeleccionarPaleta = (id) => {
    setPaletaSeleccionada(id);
    localStorage.setItem('escoltas_tema_paleta', id);
    document.documentElement.setAttribute('data-paleta', id);
    if (puedeGuardar('tema_paleta')) handleChange('tema_paleta', id);
    toast.success(`Paleta "${PALETAS.find((p) => p.id === id)?.label}" aplicada en tiempo real.`);
  };

  const ejecutarRestablecimientoFabrica = async () => {
    if (role !== 'admin' || restableciendo || textoConfirmacion.trim().toUpperCase() !== 'RESTABLECER') return;
    setRestableciendo(true);
    try {
      const resultado = await api.restablecerFabrica('todos', 'RESTABLECER');
      setModalFabrica(false);
      setTextoConfirmacion('');
      toast.success(
        'Valores de fábrica restablecidos',
        `Se limpiaron ${resultado?.totalEliminados ?? 0} registro(s) operativo(s). Todo el personal y escoltas se mantuvo intacto.`,
      );
      await cargar();
    } catch (err) {
      toast.error('No se pudo restablecer el sistema', err.message || 'Error inesperado');
    } finally {
      setRestableciendo(false);
    }
  };

  const vistasConfiguracion = puedeVerDocumentacion && (
    <div role="group" aria-label="Apartados de Configuración" className="flex flex-wrap gap-2">
      <Button size="sm" variant={vistaAjustes === 'general' ? 'primary' : 'outline'} onClick={() => setVistaAjustes('general')}>General</Button>
      <Button size="sm" variant={vistaAjustes === 'documentacion' ? 'primary' : 'outline'} onClick={() => setVistaAjustes('documentacion')}>Documentación</Button>
    </div>
  );
  if (puedeVerDocumentacion && vistaAjustes === 'documentacion') return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Ajustes y Configuración</h1>
      {vistasConfiguracion}
      <Documentacion editable={role === 'admin'} />
    </div>
  );

  return (
    <div className="space-y-6">
      {!cargando && role === "admin" && ['empresa_nombre', 'empresa_rif'].some((clave) => !ajustesEditables.has(clave)) && (
        <p className="text-sm text-slate-400">Los campos deshabilitados aún requieren configuración en el sistema.</p>
      )}
      {/* Encabezado */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-100">Ajustes y Configuración</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" leftIcon={Save} onClick={handleGuardar} disabled={cargando || guardando || !cambios.length}>
            {guardando ? 'Guardando...' : 'Guardar Ajustes'}
          </Button>
        </div>
      </div>

      {vistasConfiguracion}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* COLUMNA 1: APARIENCIA Y TEMA OSCURO */}
        <div className="lg:col-span-2 space-y-6">
          <Card bodyClassName="space-y-6">
            <div className="border-b border-slate-700/60 pb-4">
              <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
                <Moon className="h-5 w-5 text-brand-400" />
                <span>Apariencia y Modo Visual</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                La interfaz está optimizada con un fondo oscuro relajante para evitar el deslumbramiento ocular prolongado.
              </p>
            </div>

            <div className="space-y-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Selecciona la tonalidad oscura de tu preferencia
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {PALETAS.map((paleta) => {
                  const seleccionada = paletaSeleccionada === paleta.id;
                  return (
                    <button
                      key={paleta.id}
                      type="button"
                      onClick={() => handleSeleccionarPaleta(paleta.id)}
                      className={`flex flex-col text-left p-4 rounded-xl border transition-all ${
                        seleccionada
                          ? 'border-brand-500 bg-slate-800/90 ring-2 ring-brand-500/30'
                          : 'border-slate-700/60 bg-slate-900/60 hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-2">
                        <span className="font-semibold text-slate-100 text-sm">{paleta.label}</span>
                        <span
                          className="h-4 w-4 rounded-full border border-slate-600"
                          style={{ backgroundColor: paleta.color }}
                        />
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{paleta.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-slate-700/60 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Tema en este dispositivo"
                value={preferencias.tema}
                onChange={(e) => {
                  cambiarTema(e.target.value);
                  setPreferencias(leerPreferencias());
                }}
                options={[
                  { value: 'oscuro', label: 'Modo Oscuro (Recomendado descansado)' },
                  { value: 'claro', label: 'Modo Claro' },
                ]}
              />
              <Select
                label="Sonido de los avisos"
                value={String(preferencias.sonido)}
                onChange={(e) => {
                  const activado = e.target.value === 'true';
                  cambiarSonido(activado);
                  setPreferencias(leerPreferencias());
                  toast.info(activado ? 'Sonido de avisos activado.' : 'Sonido de avisos desactivado.');
                }}
                options={[
                  { value: 'true', label: 'Sonido Habilitado' },
                  { value: 'false', label: 'Silencioso' },
                ]}
              />
            </div>
          </Card>

          {/* Tasas del Mercado en Vivo: BCV, Euro, PMP Binance (clic -> Historial, Edición y Calendario SUDEBAN) */}
          {tasasEnVivo && (
            <div
              onClick={() => setModalTasas('tasas')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setModalTasas('tasas'); }}
              className="rounded-xl border border-slate-700/60 hover:border-[#ff8a00]/70 bg-slate-900/40 p-4 space-y-3 transition cursor-pointer"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-200 text-xs flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${tasasEnVivo.esBancario ? 'bg-amber-400' : 'bg-[#29c081]'} animate-pulse`} />
                  Tasas del Mercado Oficial y P2P en Tiempo Real
                  {tasasEnVivo.fuente === 'manual' && (
                    <span className="rounded bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      Manual
                    </span>
                  )}
                  {tasasEnVivo.esBancario && (
                    <span className="rounded bg-amber-500/20 border border-amber-500/50 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      🏛 Bancario ({tasasEnVivo.motivoBancario || 'SUDEBAN'})
                    </span>
                  )}
                </span>
                <span className="text-[11px] font-bold text-[#ff8a00] hover:underline">
                  Ver historial / Calendario SUDEBAN →
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {/* Tasa Dólar BCV */}
                <div className="rounded-xl border border-slate-700/60 bg-[#1c1f24] p-3 shadow-sm">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">🇺🇸 Dólar Oficial BCV</span>
                  <p className="text-lg font-black text-slate-100 mt-1">
                    Bs. {Number(tasasEnVivo.bcv_usd).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>

                {/* Tasa Euro BCV */}
                <div className="rounded-xl border border-slate-700/60 bg-[#1c1f24] p-3 shadow-sm">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">🇪🇺 Euro Oficial BCV</span>
                  <p className="text-lg font-black text-oro mt-1">
                    Bs. {Number(tasasEnVivo.bcv_eur).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <span className="text-[10px] text-slate-500 mt-2 block">Banco Central de Venezuela</span>
                </div>

                {/* Tasa PMP Binance */}
                <div className="rounded-xl border border-slate-700/60 bg-[#1c1f24] p-3 shadow-sm">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">🟡 PMP Binance P2P</span>
                  <p className="text-lg font-black text-amber-400 mt-1">
                    Bs. {Number(tasasEnVivo.pmp_binance).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <span className="text-[10px] text-slate-500 mt-2 block">Promedio Ponderado USDT</span>
                </div>
              </div>
            </div>
          )}

          {/* DATOS DE LA EMPRESA */}
          <Card bodyClassName="space-y-6">
            <div className="border-b border-slate-700/60 pb-4">
              <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
                <Building className="h-5 w-5 text-brand-400" />
                <span>Identidad de la Organización</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Datos fiscales que aparecen en reportes, nóminas y órdenes de servicio de seguridad y custodia.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Razón Social / Nombre"
                disabled={!puedeGuardar('empresa_nombre')}
                value={valores.empresa_nombre ?? ''}
                onChange={(e) => handleChange('empresa_nombre', e.target.value)}
                placeholder="Sistema de Escoltas"
              />
              <Input
                label="RIF Fiscal" maxLength={20}
                disabled={!puedeGuardar('empresa_rif')}
                value={valores.empresa_rif ?? ''}
                onChange={(e) => handleChange('empresa_rif', e.target.value)}
                placeholder="J-50123456-7"
              />
            </div>
          </Card>
        </div>

        {/* COLUMNA 2: PERFIL DEL USUARIO */}
        <div className="space-y-6">
          <Card className="relative hover:border-brand-500/50" bodyClassName="space-y-4">
            <div className="border-b border-slate-700/60 pb-4">
              <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
                <User className="h-5 w-5 text-brand-400" />
                <button type="button" aria-haspopup="dialog" onClick={abrirCuenta}
                  className="text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-400">
                  Tu Perfil de Usuario
                </button>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">Cuenta con la que has iniciado sesión</p>
            </div>

            <div className="space-y-3 text-sm">
              <div className="p-3 rounded-xl bg-slate-800/40 border border-slate-700/60">
                <span className="text-xs text-slate-400">Nombre Completo</span>
                <p className="font-semibold text-slate-100 mt-0.5">{profile?.full_name || profile?.usuario || user?.user_metadata?.full_name || 'Usuario del Sistema'}</p>
              </div>

              <div className="p-3 rounded-xl bg-slate-800/40 border border-slate-700/60">
                <span className="text-xs text-slate-400">Nombre de Usuario</span>
                <p className="font-mono text-slate-200 mt-0.5">{profile?.usuario ? '@' + profile.usuario : '—'}</p>
              </div>

              <div className="p-3 rounded-xl bg-slate-800/40 border border-slate-700/60">
                <span className="text-xs text-slate-400">Rol Activo</span>
                <div className="mt-1">
                  <Badge tone="naranja">{roleLabel}</Badge>
                </div>
              </div>
            </div>
          </Card>

          <Card className="bg-brand-950/20 border-brand-800/40" bodyClassName="space-y-3">
            <div className="flex items-center gap-2 text-brand-400 font-semibold text-sm">
              <ShieldCheck className="h-4 w-4" />
              <span>Seguridad de Sesión</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              La conexión está cifrada de extremo a extremo. Los tokens de autenticación se refrescan automáticamente en segundo plano.
            </p>
            {soportaHuella && (
              <div className="pt-2 border-t border-brand-800/40 space-y-2">
                <Button
                  type="button"
                  variant="outline"
                  fullWidth
                  leftIcon={Fingerprint}
                  onClick={() => setHuellaOpen(true)}
                  title="Activar el ingreso con huella/biometría en este equipo"
                >
                  Entrar con huella (este equipo)
                </Button>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  La huella se activa por equipo: registra la biometría de este dispositivo para entrar más rápido.
                </p>
              </div>
            )}
          </Card>

          {role === 'admin' && <DescargarRespaldo />}
          {role === 'admin' && (
            <Card className="border-rose-500/40 bg-rose-950/15" bodyClassName="space-y-4">
              <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
                <RotateCcw className="h-4 w-4 shrink-0" />
                <span>Valores de Fábrica por Módulo (Solo Admin)</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Restablece un módulo puntual después de hacer pruebas o reinicia todos los módulos operativos de una vez.
              </p>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-3 text-xs text-emerald-200">
                <strong className="block text-emerald-300 mb-0.5">Protegido (NO se borra):</strong>
                Los 23 escoltas base (fotos, fotos de cédula, grados y grupos LANCERO, KAIBIL y PACHACUTE), Usuarios, Roles y Turnos base.
              </div>
              <div className="grid grid-cols-1 gap-2">
                <BotonRestablecerModulo modulo="personal" label="Restablecer Personal (conserva base)" fullWidth onRestablecido={cargar} />
                <BotonRestablecerModulo modulo="descansos" label="Restablecer Descansos y Rotación" fullWidth onRestablecido={cargar} />
                <BotonRestablecerModulo modulo="nomina" label="Restablecer Nómina y Pagos" fullWidth onRestablecido={cargar} />
                <BotonRestablecerModulo modulo="rrhh" label="Restablecer Recursos Humanos" fullWidth onRestablecido={cargar} />
                <BotonRestablecerModulo modulo="choferes" label="Restablecer Choferes y Flota" fullWidth onRestablecido={cargar} />
                <BotonRestablecerModulo modulo="auditoria" label="Restablecer Bitácora" fullWidth onRestablecido={cargar} />
              </div>
              <div className="border-t border-rose-500/30 pt-3">
                <Button
                  variant="danger"
                  fullWidth
                  leftIcon={RotateCcw}
                  onClick={() => {
                    setTextoConfirmacion('');
                    setModalFabrica(true);
                  }}
                >
                  Restablecer Todos los Módulos
                </Button>
              </div>
            </Card>
          )}
        </div>
      </div>

      <HistorialTasasModal
        open={Boolean(modalTasas)}
        pestanaInicial={modalTasas || 'tasas'}
        tasasActivas={tasasEnVivo}
        onTasasActualizadas={setTasasEnVivo}
        onClose={() => setModalTasas(false)}
      />

      {huellaOpen && <HuellaModal onClose={() => setHuellaOpen(false)} />}

      {/* Modal de Confirmación Estricta de Restablecimiento de Fábrica */}
      {role === 'admin' && (
        <Modal
          open={modalFabrica}
          onClose={() => { if (!restableciendo) setModalFabrica(false); }}
          title="Restablecer Valores de Fábrica"
          description="Esta acción vaciará los módulos operativos para dejar el sistema listo para nuevas pruebas."
          footer={
            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <Button
                variant="danger"
                leftIcon={RotateCcw}
                loading={restableciendo}
                disabled={restableciendo || textoConfirmacion.trim().toUpperCase() !== 'RESTABLECER'}
                onClick={ejecutarRestablecimientoFabrica}
                fullWidth
                className="sm:w-auto"
              >
                Sí, restablecer de fábrica
              </Button>
              <Button
                variant="outline"
                disabled={restableciendo}
                onClick={() => setModalFabrica(false)}
                fullWidth
                className="sm:w-auto"
              >
                Cancelar
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs text-rose-200">
              <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-rose-300">Se eliminarán permanentemente los registros de:</p>
                <p>Nómina, Pagos y Recibos · Descansos y Permisos · Matriz de Rotación y Calendario · Asistencias · Asignaciones y Destinos · Anticipos/RRHH · Choferes/Viajes · Bitácora de Auditoría.</p>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-3.5 text-xs text-emerald-200">
              <p className="font-bold text-emerald-300">Permanecerá 100% intacto:</p>
              <p className="mt-1">Toda la data cargada en <strong>Personal y Escoltas</strong> (integrantes, fotos, fotos de cédula, grados y grupos LANCERO, KAIBIL, PACHACUTE y TROPAS), así como Usuarios, Roles y Turnos.</p>
            </div>

            <Input
              label="Escribe RESTABLECER para confirmar"
              value={textoConfirmacion}
              disabled={restableciendo}
              onChange={(e) => setTextoConfirmacion(e.target.value.toLocaleUpperCase('es'))}
              placeholder="RESTABLECER"
            />
          </div>
        </Modal>
      )}
    </div>
  );
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext.jsx';
import { useToast } from '../components/ui.jsx';
import { cerrarCanal, crearCanal } from '../lib/realtime.js';
import { supabase } from '../lib/supabase.js';

const RealtimeContext = createContext(null);

const TABLAS_RRHH = ['personal', 'personal_sueldos', 'personal_cargos', 'anticipos_prestamos', 'rrhh_eventos', 'rrhh_descansos'];
const TABLAS_CHOFERES = ['choferes_conductores', 'choferes_viajes', 'choferes_viaticos', 'choferes_pagos',
  'vehiculos_catalogo', 'choferes_clasificaciones_viaje'];

/** Qué tablas puede observar cada rol. RLS decide qué filas llegan. */
const TABLAS_POR_ROL = {
  admin: [
    'profiles', 'escoltas', 'grados', 'clientes', 'turnos', 'tipos_permiso',
    'asignaciones', 'asistencias', 'permisos', 'periodos_nomina',
    'nomina_detalles', 'pagos', 'auditoria',
    'custom_roles', 'usuarios_autorizados', ...TABLAS_RRHH, ...TABLAS_CHOFERES,
    'roles', 'permisos_sistema', 'rol_permisos', 'roles_permisos', 'ajustes_sistema',
  ],
  supervisor: [
    ...TABLAS_RRHH, ...TABLAS_CHOFERES,
    'profiles', 'escoltas', 'grados', 'clientes', 'turnos', 'tipos_permiso',
    'asignaciones', 'asistencias', 'permisos', 'periodos_nomina',
    'roles', 'permisos_sistema', 'rol_permisos', 'roles_permisos', 'ajustes_sistema',
  ],
  contador: [
    ...TABLAS_RRHH, ...TABLAS_CHOFERES,
    'profiles', 'escoltas', 'periodos_nomina', 'nomina_detalles', 'pagos',
    'roles', 'permisos_sistema', 'rol_permisos', 'roles_permisos', 'ajustes_sistema',
  ],
  rrhh: ['profiles', 'escoltas', 'roles_permisos', 'ajustes_sistema', ...TABLAS_RRHH],
  chofer: ['profiles', 'roles_permisos', 'ajustes_sistema', ...TABLAS_CHOFERES],
  escolta: [
    'profiles', 'escoltas', 'tipos_permiso', 'asignaciones', 'asistencias', 'permisos', 'nomina_detalles',
    'periodos_nomina', 'roles', 'permisos_sistema', 'rol_permisos',
    'roles_permisos', 'ajustes_sistema',
  ],
};

/** Avisos breves para cambios importantes ocurridos en otro dispositivo. */
function notificarCambioCritico(evento, usuarioId, toast) {
  const { tabla, tipo, nuevo, anterior } = evento;
  if (!nuevo) return;

  if (tabla === 'permisos' && tipo === 'UPDATE' && anterior?.estado === 'pendiente') {
    if (nuevo.estado === 'aprobado' || nuevo.estado === 'rechazado') {
      if (nuevo.aprobado_por && nuevo.aprobado_por !== usuarioId) {
        toast.info(
          nuevo.estado === 'aprobado' ? 'Permiso aprobado' : 'Permiso rechazado',
          'Una solicitud cambió de estado en tiempo real.',
        );
      }
    }
  }

  if (tabla === 'pagos' && tipo === 'UPDATE' && nuevo.estado === 'confirmado' && anterior?.estado !== 'confirmado') {
    if (nuevo.registrado_por && nuevo.registrado_por !== usuarioId) {
      toast.success('Pago confirmado', 'El registro se actualizó en tiempo real.');
    }
  }

  if (tabla === 'periodos_nomina' && tipo === 'UPDATE' && anterior?.estado !== nuevo.estado) {
    if (nuevo.estado === 'cerrado' || nuevo.estado === 'pagado') {
      toast.info('Nómina actualizada', `El periodo ahora está ${nuevo.estado}.`);
    }
  }
}

export function RealtimeProvider({ children }) {
  const { autenticado, loading, role, user } = useAuth();
  const toast = useToast();
  const [estado, setEstado] = useState('desconectado');
  const [ultimoEvento, setUltimoEvento] = useState(null);
  const listeners = useRef(new Set());
  const generacionCanal = useRef(0);

  /**
   * Suscribe un callback a todos los cambios recibidos. Devuelve una
   * función para darse de baja; los hooks de pantalla la usan para recargar.
   */
  const suscribirseCambios = useCallback((callback) => {
    listeners.current.add(callback);
    return () => listeners.current.delete(callback);
  }, []);

  useEffect(() => {
    if (loading || !autenticado) {
      setEstado('desconectado');
      return undefined;
    }

    const tablas = TABLAS_POR_ROL[role] || TABLAS_POR_ROL.escolta;
    setEstado('conectando');

    let vigente = true;
    let canal;
    let reintento;
    const publicar = (evento) => {
      listeners.current.forEach((callback) => {
        try { callback(evento); } catch { /* un listener no debe romper a los demás */ }
      });
    };
    const conectar = async () => {
      // Espera a que Realtime tome el JWT actual y deja que Supabase lo renueve.
      await supabase.realtime.setAuth();
      if (!vigente) return;
      canal = crearCanal({
        nombre: `escoltas-${role}-${user?.id || 'anon'}-${++generacionCanal.current}`,
        tablas,
        onCambio: (evento) => {
          if (!vigente) return;
          setUltimoEvento(evento);
          publicar(evento);
          notificarCambioCritico(evento, user?.id, toast);
        },
      });
      canal.subscribe((estadoCanal) => {
        if (!vigente) return;
        if (estadoCanal === 'SUBSCRIBED') {
          setEstado('conectado');
          publicar({ tipo: 'RECONEXION' });
        } else {
          setEstado('reconectando');
          if (estadoCanal === 'CLOSED') programarReintento();
        }
      });
    };

    const intentar = () => conectar().catch(() => {
      if (vigente) {
        setEstado('reconectando');
        programarReintento();
      }
    });
    const programarReintento = () => {
      window.clearTimeout(reintento);
      reintento = window.setTimeout(intentar, 3000);
    };
    intentar();

    return () => {
      vigente = false;
      window.clearTimeout(reintento);
      cerrarCanal(canal);
    };
  }, [autenticado, loading, role, user?.id, toast]);

  const valor = useMemo(
    () => ({
      estado,
      conectado: estado === 'conectado',
      ultimoEvento,
      suscribirseCambios,
    }),
    [estado, ultimoEvento, suscribirseCambios],
  );

  return <RealtimeContext.Provider value={valor}>{children}</RealtimeContext.Provider>;
}

export function useRealtime() {
  const contexto = useContext(RealtimeContext);
  if (!contexto) throw new Error('useRealtime debe usarse dentro de RealtimeProvider.');
  return contexto;
}

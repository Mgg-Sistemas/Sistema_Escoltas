import { supabase } from './supabase.js';

const origenConfigurado = (import.meta.env.VITE_API_URL || '').trim();
const esPlantilla = !origenConfigurado || /tu-dominio|REEMPLAZAR/i.test(origenConfigurado);
const esOrigenLocal = (valor) =>
  /^https?:\/\/(?:localhost|127\.0\.0\.1|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?\/?$/i.test(valor);

// Si el frontend se abre desde otro equipo (por ejemplo, un celular),
// `localhost` apunta a ese dispositivo. Se deriva el backend del mismo host
// siempre que la configuración sea local, aunque haya cambiado la IP de la PC.
const navegador = typeof window === 'undefined' ? null : window;
const mismoHost = Boolean(
  navegador
    && navegador.location.protocol === 'http:'
    && navegador.location.hostname !== 'localhost'
    && !/^127\./.test(navegador.location.hostname),
);
const origenDerivado = navegador
  ? (navegador.location.protocol === 'https:'
      ? navegador.location.origin
      : `http://${navegador.location.hostname}:4000`)
  : 'http://localhost:4000';
const origenEfectivo = esPlantilla || (mismoHost && esOrigenLocal(origenConfigurado))
  ? origenDerivado
  : origenConfigurado || origenDerivado;

export const API_URL = origenEfectivo.replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, code, status) {
    super(message);
    this.name = 'ApiError';
    this.code = code || null;
    this.status = status || null;
  }
}

let renovacionEnCurso;

function renovarSesion() {
  if (!renovacionEnCurso) {
    renovacionEnCurso = supabase.auth.refreshSession()
      .then(({ data }) => data?.session?.access_token || null)
      .catch(() => null)
      .finally(() => { renovacionEnCurso = undefined; });
  }
  return renovacionEnCurso;
}

async function obtenerToken(tokenRechazado) {
  const { data } = await supabase.auth.getSession();
  const sesion = data?.session;
  const tokenActual = sesion?.access_token || null;
  if (!tokenActual) return null;
  if (tokenRechazado && tokenActual === tokenRechazado) return renovarSesion();
  const porVencer = sesion.expires_at && sesion.expires_at <= Math.floor(Date.now() / 1000) + 30;
  return porVencer ? renovarSesion() : tokenActual;
}

/**
 * Cliente único para el backend Node. Todas las respuestas esperadas son
 * { ok: true, data } o { ok: false, error: { message, code } }.
 */
export async function apiFetch(ruta, { method = 'GET', body, senal, respuestaCruda = false } = {}) {
  const token = await obtenerToken();
  const headers = { Accept: 'application/json' };

  const binario = typeof Blob !== 'undefined' && body instanceof Blob;
  if (body !== undefined) headers['Content-Type'] = binario ? body.type : 'application/json';

  // Las lecturas y la confirmación de clave son idempotentes: se reintentan
  // ante una caída breve del backend. Nunca se reintentan pagos ni altas.
  const reintentable = method === 'GET' || method === 'HEAD'
    || (method === 'POST' && ruta === '/auth/clave-confirmada');
  const intentos = reintentable ? 3 : 1;
  let respuesta;

  const rutaNormalizada = ruta.startsWith('/api/') ? ruta.slice(4) : ruta.startsWith('/api') ? ruta.slice(4) : ruta;

  const ejecutarFetch = async (authToken) => {
    const reqHeaders = { ...headers };
    if (authToken) reqHeaders.Authorization = `Bearer ${authToken}`;
    const url = `${API_URL}/api${rutaNormalizada.startsWith('/') ? rutaNormalizada : `/${rutaNormalizada}`}`;
    const payload = binario || body === undefined ? body : JSON.stringify(body);

    let resp;
    for (let intento = 0; intento < intentos; intento += 1) {
      try {
        resp = await fetch(url, {
          method,
          headers: reqHeaders,
          body: payload,
          signal: senal,
        });
        break;
      } catch (error) {
        if (error?.name === 'AbortError') throw error;
        if (intento + 1 === intentos) break;
        await new Promise((resolver) => setTimeout(resolver, 350 * (intento + 1)));
      }
    }
    return resp;
  };

  respuesta = await ejecutarFetch(token);

  const fueRechazoDeSesion = async (res) =>
    res?.status === 401 && (await res.clone().json().catch(() => null))?.error?.code === 'NO_AUTENTICADO';
  if (await fueRechazoDeSesion(respuesta)) {
    const tokenRefrescado = await obtenerToken(token);
    if (tokenRefrescado && tokenRefrescado !== token) respuesta = await ejecutarFetch(tokenRefrescado);
    if (await fueRechazoDeSesion(respuesta)) {
      throw new ApiError('Tu sesión ya no es válida. Vuelve a iniciar sesión.', 'SESION_EXPIRADA', 401);
    }
  }

  if (!respuesta) {
    throw new ApiError(
      `No se pudo conectar con el servidor (${API_URL}). Revisa que el backend esté activo y la URL configurada.`,
      'RED_NO_DISPONIBLE',
    );
  }

  if (respuestaCruda && respuesta.ok) return respuesta;
  let resultado = null;
  try {
    resultado = await respuesta.json();
  } catch {
    throw new ApiError('El servidor devolvió una respuesta inesperada.', 'RESPUESTA_INVALIDA', respuesta.status);
  }

  if (!respuesta.ok || resultado?.ok === false) {
    const mensaje = resultado?.error?.message;
    throw new ApiError(
      mensaje || `Error del servidor (${respuesta.status}). Intenta nuevamente.`,
      resultado?.error?.code,
      respuesta.status,
    );
  }

  return resultado?.data ?? null;
}

export const api = {
  resumenDashboard: () => apiFetch('/dashboard/resumen'),
  quienSoy: () => apiFetch('/me'),
  revisarPermiso: (id, estado, notasRevision = '') =>
    apiFetch(`/permisos/${id}/revision`, {
      method: 'PATCH',
      body: { estado, notas_revision: notasRevision },
    }),
  cerrarPeriodo: (id) => apiFetch(`/nominas/periodos/${id}/cerrar`, { method: 'POST' }),
  consultarPagoPeriodo: (id) => apiFetch(`/nominas/periodos/${id}/pagar`),
  pagarPeriodo: (id, datos) => apiFetch(`/nominas/periodos/${id}/pagar`, { method: 'POST', body: datos }),
  registrarPago: (pago) => apiFetch('/pagos', { method: 'POST', body: pago }),
  actualizarPago: (id, cambios) => apiFetch(`/pagos/${id}`, { method: 'PATCH', body: cambios }),
  // Usuarios, roles y ajustes (operaciones privilegiadas del backend).
  listarUsuarios: () => apiFetch('/usuarios'),
  crearUsuario: (datos) => apiFetch('/usuarios', { method: 'POST', body: datos }),
  actualizarUsuario: (id, cambios) => apiFetch(`/usuarios/${id}`, { method: 'PATCH', body: cambios }),
  restablecerClaveUsuario: (id) => apiFetch(`/usuarios/${id}/restablecer-clave`, { method: 'POST' }),
  desbloquearUsuario: (id) => apiFetch(`/usuarios/${id}/desbloquear`, { method: 'POST' }),
  obtenerRoles: () => apiFetch('/roles'),
  guardarPermisosRol: (datos) => apiFetch('/roles/permisos', { method: 'PUT', body: datos }),
  listarAjustes: () => apiFetch('/ajustes'),
  guardarAjustes: (cambios) => {
    const lista = Array.isArray(cambios)
      ? cambios
      : Object.entries(cambios || {}).map(([clave, valor]) => ({
          clave,
          valor: valor != null ? String(valor) : '',
        }));
    return apiFetch('/ajustes', { method: 'PATCH', body: { cambios: lista } });
  },
  restablecerFabrica: (modulo = 'todos', confirmacion = '') =>
    apiFetch('/ajustes/restablecer-fabrica', { method: 'POST', body: { modulo, confirmacion } }),
  obtenerTasas: () => apiFetch('/tasas'),
  listarHistorialTasas: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
    ).toString();
    return apiFetch(`/tasas/historial${qs ? `?${qs}` : ''}`);
  },
  guardarTasaManual: ({ fecha, moneda, tasa }) =>
    apiFetch('/tasas/manual', { method: 'POST', body: { fecha, moneda, tasa } }),
  eliminarTasaManual: ({ fecha, moneda }) =>
    apiFetch('/tasas/manual', { method: 'DELETE', body: { fecha, moneda } }),
  refrescarTasas: () => apiFetch('/tasas/refrescar', { method: 'POST' }),
  cambiarClave: (clave, confirmacion) =>
    apiFetch('/auth/cambiar-clave', { method: 'POST', body: { clave, confirmacion } }),

  // Recursos Humanos (RRHH)
  listarPersonal: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch(`/rrhh/personal${qs ? `?${qs}` : ''}`);
  },
  obtenerPersonal: (id) => apiFetch(`/rrhh/personal/${id}`),
  crearPersonal: (datos) => apiFetch('/rrhh/personal', { method: 'POST', body: datos }),
  actualizarPersonal: (id, datos) => apiFetch(`/rrhh/personal/${id}`, { method: 'PUT', body: datos }),
  cambiarSueldoPersonal: (id, datos) => apiFetch(`/rrhh/personal/${id}/sueldo`, { method: 'POST', body: datos }),
  cambiarCargoPersonal: (id, datos) => apiFetch(`/rrhh/personal/${id}/cargo`, { method: 'POST', body: datos }),
  listarAnticipos: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch(`/rrhh/anticipos${qs ? `?${qs}` : ''}`);
  },
  crearAnticipo: (datos) => apiFetch('/rrhh/anticipos', { method: 'POST', body: datos }),
  listarEmpresas: () => apiFetch('/rrhh/empresas'),
  listarTabulador: () => apiFetch('/rrhh/tabulador'),
  guardarTabulador: (datos) => apiFetch('/rrhh/tabulador', { method: 'POST', body: datos }),

  // Choferes y Flota
  listarConductores: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch(`/choferes/conductores${qs ? `?${qs}` : ''}`);
  },
  crearConductor: (datos) => apiFetch('/choferes/conductores', { method: 'POST', body: datos }),
  actualizarConductor: (id, datos) => apiFetch(`/choferes/conductores/${id}`, { method: 'PUT', body: datos }),
  listarViajes: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch(`/choferes/viajes${qs ? `?${qs}` : ''}`);
  },
  crearViaje: (datos) => apiFetch('/choferes/viajes', { method: 'POST', body: datos }),
  cambiarEstadoViaje: (id, datos) => apiFetch(`/choferes/viajes/${id}/estado`, { method: 'PATCH', body: datos }),
  listarViaticos: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch(`/choferes/viaticos${qs ? `?${qs}` : ''}`);
  },
  crearViatico: (datos) => apiFetch('/choferes/viaticos', { method: 'POST', body: datos }),
  listarPagosChoferes: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch(`/choferes/pagos${qs ? `?${qs}` : ''}`);
  },
  crearPagoChofer: (datos) => apiFetch('/choferes/pagos', { method: 'POST', body: datos }),
  listarFlota: () => apiFetch('/choferes/flota'),
  crearFlota: (datos) => apiFetch('/choferes/flota', { method: 'POST', body: datos }),
  actualizarFlota: (id, datos) => apiFetch(`/choferes/flota/${id}`, { method: 'PUT', body: datos }),
  listarClasificacionesViaje: () => apiFetch('/choferes/clasificaciones'),

  // Roles personalizados y autorizados
  listarRolesPersonalizados: () => apiFetch('/roles/custom'),
  listarRolesPersonalizadosAsignables: () => apiFetch('/roles/custom/asignables'),
  guardarRolPersonalizado: (datos) => apiFetch('/roles/custom', { method: 'POST', body: datos }),
  eliminarRolPersonalizado: (key) => apiFetch(`/roles/custom/${key}`, { method: 'DELETE' }),
  listarAutorizados: () => apiFetch('/roles/autorizados'),
  crearAutorizado: (datos) => apiFetch('/roles/autorizados', { method: 'POST', body: datos }),
  eliminarAutorizado: (id) => apiFetch(`/roles/autorizados/${id}`, { method: 'DELETE' }),
};

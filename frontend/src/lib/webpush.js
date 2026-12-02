/* ============================================================
   Sistema de Escoltas · Web Push
   Registra public/sw.js, gestiona permisos, preferencias por módulo,
   vibración en dispositivos móviles y notificación nativa.
   ============================================================ */

const VAPID_PUBLIC = (import.meta.env?.VITE_VAPID_PUBLIC_KEY ?? '').trim();
const SW_URL = '/sw.js';

export const MODULOS_NOTIFICACION = [
  { key: 'personal', label: 'Personal y Equipos', icono: '👥', hint: 'Cambios de grupo, rotaciones y vigencia de carnets' },
  { key: 'permisos', label: 'Descansos y Permisos', icono: '📋', hint: 'Solicitudes de permiso, aprobaciones y rechazos' },
  { key: 'distribucion', label: 'Turnos y Rotación', icono: '🛡️', hint: 'Cambios de turno, rotaciones y coberturas' },
  { key: 'nomina', label: 'Nómina y Pagos', icono: '💵', hint: 'Pagos registrados, cierres de período y recibos' },
  { key: 'usuarios', label: 'Sistema y Seguridad', icono: '🔐', hint: 'Alertas administrativas y accesos' },
];

const STORAGE_KEY_MODULOS_NOTIF = 'escoltas.notif_modulos_activos';
const STORAGE_KEY_PUSH_HABILITADO = 'escoltas.push_habilitado';

const MODULOS_DEFECTO = {
  personal: true,
  permisos: true,
  distribucion: true,
  nomina: true,
  usuarios: true,
};

let _modulosMemoria = { ...MODULOS_DEFECTO };

export function soportaPush() {
  return (
    typeof navigator !== 'undefined'
    && 'serviceWorker' in navigator
    && typeof window !== 'undefined'
    && 'PushManager' in window
    && 'Notification' in window
  );
}

export function estadoPermisoNotif() {
  if (!soportaPush()) return 'no-soportado';
  return Notification.permission;
}

let registro = null;

export function registrarServiceWorkerPush() {
  if (!soportaPush()) return Promise.resolve(null);
  if (!registro) {
    registro = navigator.serviceWorker.register(SW_URL).catch((e) => {
      registro = null;
      console.warn('No se pudo registrar el service worker de push:', e);
      return null;
    });
  }
  return registro;
}

function urlB64ToUint8Array(base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  const arr = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) arr[i] = raw.charCodeAt(i);
  return arr;
}

export function getModulosNotifActivos() {
  if (typeof window === 'undefined') return _modulosMemoria;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MODULOS_NOTIF);
    if (!raw) return { ...MODULOS_DEFECTO };
    const parsed = JSON.parse(raw);
    return { ...MODULOS_DEFECTO, ...parsed };
  } catch {
    return { ...MODULOS_DEFECTO };
  }
}

export function isModuloNotifActivo(key) {
  const activos = getModulosNotifActivos();
  return activos[key] ?? true;
}

export function setModuloNotifActivo(key, activo) {
  const actuales = getModulosNotifActivos();
  actuales[key] = activo;
  _modulosMemoria = actuales;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY_MODULOS_NOTIF, JSON.stringify(actuales));
    } catch { /* ignore */ }
  }
  return actuales;
}

export function setTodosModulosNotif(activo) {
  const todos = Object.keys(MODULOS_DEFECTO).reduce((acc, k) => {
    acc[k] = activo;
    return acc;
  }, {});
  _modulosMemoria = todos;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY_MODULOS_NOTIF, JSON.stringify(todos));
    } catch { /* ignore */ }
  }
  return todos;
}

export function isPushHabilitado() {
  if (!soportaPush()) return false;
  if (typeof window === 'undefined') return false;
  if (Notification.permission !== 'granted') return false;
  const pref = localStorage.getItem(STORAGE_KEY_PUSH_HABILITADO);
  return pref === null ? true : pref === '1';
}

export async function activarNotificaciones() {
  if (!soportaPush()) return { ok: false, motivo: 'Este navegador no soporta notificaciones push.' };
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') {
    return { ok: false, motivo: 'No se concedió el permiso de notificaciones en el navegador.' };
  }
  const reg = await registrarServiceWorkerPush();
  if (!reg) return { ok: false, motivo: 'No se pudo registrar el service worker.' };

  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY_PUSH_HABILITADO, '1');
  }

  if (VAPID_PUBLIC) {
    try {
      const previa = await reg.pushManager.getSubscription();
      if (!previa) {
        await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlB64ToUint8Array(VAPID_PUBLIC),
        });
      }
    } catch (e) {
      console.warn('No se pudo suscribir al push remoto:', e);
    }
  }
  return { ok: true };
}

export async function desactivarNotificaciones() {
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY_PUSH_HABILITADO, '0');
  }
  if (!soportaPush()) return;
  const reg = await navigator.serviceWorker.getRegistration(SW_URL);
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await sub.unsubscribe().catch(() => { /* best-effort */ });
  }
}

export async function togglePushHabilitado(habilitar) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY_PUSH_HABILITADO, habilitar ? '1' : '0');
  }
  if (!soportaPush()) return { ok: false, motivo: 'Este navegador no soporta notificaciones push.' };
  if (habilitar) return activarNotificaciones();
  await desactivarNotificaciones();
  return { ok: true };
}

export async function emitirWebPush({ titulo, cuerpo, url = '/', modulo = null, tag = null, vibrar = true }) {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (!isPushHabilitado()) return false;
  if (modulo && !isModuloNotifActivo(modulo)) return false;

  try {
    const etiqueta = tag || (modulo ? `escoltas-${modulo}` : 'escoltas-alerta');
    const notificationOptions = {
      body: cuerpo,
      icon: '/favicon.png',
      badge: '/favicon.png',
      tag: etiqueta,
      renotify: Boolean(etiqueta),
      data: { url },
    };

    if ('serviceWorker' in navigator) {
      const reg = (await navigator.serviceWorker.getRegistration(SW_URL)) || (await registrarServiceWorkerPush());
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(titulo, notificationOptions);
        if (vibrar && typeof navigator.vibrate === 'function') {
          try { navigator.vibrate([200, 100, 200]); } catch { /* ignore */ }
        }
        return true;
      }
    }

    new Notification(titulo, notificationOptions);
    if (vibrar && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate([200, 100, 200]); } catch { /* ignore */ }
    }
    return true;
  } catch (e) {
    console.warn('Error al emitir notificación nativa:', e);
    return false;
  }
}

export async function probarNotificacionPush() {
  if (!soportaPush()) {
    return { ok: false, motivo: 'Este navegador no soporta notificaciones en este dispositivo.' };
  }
  if (Notification.permission !== 'granted') {
    const res = await activarNotificaciones();
    if (!res.ok) return res;
  } else {
    localStorage.setItem(STORAGE_KEY_PUSH_HABILITADO, '1');
  }

  try {
    const reg = (await navigator.serviceWorker.getRegistration(SW_URL)) || (await registrarServiceWorkerPush());
    const titulo = '🔔 Escoltas · Notificación de prueba';
    const opciones = {
      body: 'Las notificaciones push en este dispositivo están funcionando correctamente.',
      icon: '/favicon.png',
      badge: '/favicon.png',
      tag: 'escoltas-push-test',
      renotify: true,
      data: { url: '/' },
    };

    if (reg && 'showNotification' in reg) {
      await reg.showNotification(titulo, opciones);
    } else {
      new Notification(titulo, opciones);
    }
    if (typeof navigator.vibrate === 'function') {
      try { navigator.vibrate([150, 80, 150]); } catch { /* ignore */ }
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, motivo: err instanceof Error ? err.message : 'Error al mostrar la notificación.' };
  }
}

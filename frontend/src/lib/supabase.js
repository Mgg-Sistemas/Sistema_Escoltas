import { createClient } from '@supabase/supabase-js';

// Prioridad para la configuración:
// 1. Inyectada en tiempo de ejecución por el backend en window.__APP_CONFIG__
// 2. Variables de entorno compiladas por Vite
// 3. Clave pública anon y URL del proyecto Supabase
const configInyectada = typeof window !== 'undefined' ? (window.__APP_CONFIG__ || {}) : {};

const URL_SUPABASE =
  configInyectada.supabaseUrl ||
  import.meta.env.VITE_SUPABASE_URL ||
  'https://rznkopetlmitfxcixjcr.supabase.co';

const CLAVE_ANON =
  configInyectada.supabaseAnonKey ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_6PsrUAxivNzx1dgKw1SJ8g_7xG54cN4';

export const CLAVE_MANTENER_SESION = 'escoltas:mantener-sesion';

/**
 * Cliente Supabase con sesión siempre persistente en window.localStorage.
 * La sesión se mantiene activa de forma indefinida aunque se cierre el navegador,
 * hasta que el usuario decida explícitamente cerrar sesión.
 */
export const supabase = createClient(URL_SUPABASE, CLAVE_ANON, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: typeof window !== 'undefined' ? window.localStorage : undefined,
  },
});

export const supabaseConfigurado = Boolean(
  CLAVE_ANON && CLAVE_ANON !== 'anon-key-pendiente'
);

/** La sesión siempre se mantiene activa */
export function mantenerSesionActiva() {
  return true;
}

/** Configuración de mantener sesión (siempre persistente en localStorage) */
export function configurarMantenerSesion(_activar) {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(CLAVE_MANTENER_SESION, '1');
    }
  } catch {
    // Almacenamiento no disponible
  }
}

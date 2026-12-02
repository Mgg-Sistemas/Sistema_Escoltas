/* ============================================================
   SISTEMA ESCOLTAS · Login con huella (WebAuthn / passkeys)
   Registro y autenticación mediante credenciales WebAuthn.
   ============================================================ */
import { startRegistration, startAuthentication } from '@simplewebauthn/browser';
import { apiFetch } from './api.js';
import { supabase } from './supabase.js';

const HINT_KEY = 'escoltas_last_login_usuario';
const HUELLA_ACTIVA_KEY = 'escoltas_webauthn_usuario';

const CLAVE_DISPOSITIVO = 'escoltas_webauthn_dispositivo.';
const usuarioHuella = (usuario) => String(usuario || '').trim().normalize('NFKC').toLocaleLowerCase('es');

function registroLocal(usuario) {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_DISPOSITIVO + usuarioHuella(usuario)) || 'null');
  } catch { return null; }
}

export function hayHuellaEnEsteEquipo(usuario) {
  return Boolean(registroLocal(usuario)?.token);
}

export function isWebAuthnSupported() {
  return typeof window !== 'undefined' && typeof window.PublicKeyCredential !== 'undefined';
}

export function ultimoUsuarioUsado() {
  try {
    return localStorage.getItem(HINT_KEY) || localStorage.getItem(HUELLA_ACTIVA_KEY);
  } catch {
    return null;
  }
}

export function huellaHint() {
  try {
    const usuario = localStorage.getItem(HUELLA_ACTIVA_KEY);
    return hayHuellaEnEsteEquipo(usuario) ? usuario : null;
  } catch {
    return null;
  }
}

export function guardarUltimoUsuarioUsado(usuario, conHuella = false) {
  try {
    const u = String(usuario || '').trim();
    if (!u) return;
    localStorage.setItem(HINT_KEY, u);
    if (conHuella) localStorage.setItem(HUELLA_ACTIVA_KEY, u);
  } catch {
    /* ignore */
  }
}

export function olvidarUltimoUsuarioUsado() {
  try {
    localStorage.removeItem(HINT_KEY);
    localStorage.removeItem(HUELLA_ACTIVA_KEY);
  } catch {
    /* ignore */
  }
}

export function etiquetaDispositivo() {
  const ua = navigator.userAgent;
  let so = 'Equipo';
  if (/Windows/i.test(ua)) so = 'Windows';
  else if (/Android/i.test(ua)) so = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) so = 'iPhone/iPad';
  else if (/Mac OS X/i.test(ua)) so = 'Mac';
  else if (/Linux/i.test(ua)) so = 'Linux';
  let nav = 'navegador';
  if (/Edg\//i.test(ua)) nav = 'Edge';
  else if (/Chrome\//i.test(ua)) nav = 'Chrome';
  else if (/Firefox\//i.test(ua)) nav = 'Firefox';
  else if (/Safari\//i.test(ua)) nav = 'Safari';
  return `${so} · ${nav}`;
}

export function errorHuellaDelNavegador(error, accion) {
  const nombre = error?.cause?.name || error?.name;
  if (nombre !== 'NotAllowedError' && nombre !== 'AbortError') return error;
  const mensaje = accion === 'registro'
    ? 'El registro de huella no se completó. Verifica que el teléfono tenga activado el bloqueo de pantalla y vuelve a intentarlo.'
    : 'La verificación con huella no se completó. Vuelve a intentarlo. Si en este teléfono aún no has configurado la huella para esta cuenta, entra con tu contraseña y actívala desde Mi cuenta.';
  return new Error(mensaje, { cause: error });
}

export async function enrolarHuella(deviceLabel, usuarioVisible) {
  if (!isWebAuthnSupported()) throw new Error('Este equipo o navegador no soporta huella.');
  const opciones = await apiFetch('/auth/huella/register-options', { method: 'POST', body: {} });
  const attResp = await startRegistration({ optionsJSON: opciones }).catch((error) => {
    throw errorHuellaDelNavegador(error, 'registro');
  });
  const tokenDispositivo = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) => n.toString(16).padStart(2, '0')).join('');
  const registro = await apiFetch('/auth/huella/register-verify', {
    method: 'POST',
    body: {
      response: attResp,
      tokenDispositivo,
      deviceLabel: (deviceLabel || etiquetaDispositivo()).slice(0, 80),
    },
  });
  if (usuarioVisible) {
    localStorage.setItem(CLAVE_DISPOSITIVO + usuarioHuella(usuarioVisible), JSON.stringify({ token: tokenDispositivo, id: registro.id }));
    guardarUltimoUsuarioUsado(usuarioVisible, true);
  }
}

export async function loginConHuella(usuario) {
  if (!isWebAuthnSupported()) throw new Error('Este equipo o navegador no soporta huella.');
  const identificador = String(usuario || '').trim();
  if (!identificador) throw new Error('Escribe tu usuario para entrar con huella.');

  const tokenDispositivo = registroLocal(identificador)?.token;
  if (!tokenDispositivo) throw new Error('No hay huella activa en este equipo para ese usuario. Entra con tu contraseña y actívala desde Mi cuenta.');
  const opciones = await apiFetch('/auth/huella/login-options', {
    method: 'POST',
    body: { usuario: identificador, tokenDispositivo },
  });
  const authResp = await startAuthentication({ optionsJSON: opciones }).catch((error) => {
    throw errorHuellaDelNavegador(error, 'ingreso');
  });
  const res = await apiFetch('/auth/huella/login-verify', {
    method: 'POST',
    body: { usuario: identificador, response: authResp, tokenDispositivo },
  });
  if (!res?.token_hash) throw new Error('No se pudo iniciar sesión con huella.');

  const { data, error } = await supabase.auth.verifyOtp({
    token_hash: res.token_hash,
    type: 'magiclink',
  });
  if (error) throw error;
  guardarUltimoUsuarioUsado(res.usuario || identificador, true);
  return data;
}

export async function listarDispositivos() {
  return (await apiFetch('/auth/huella/dispositivos')) || [];
}

export async function eliminarDispositivo(id) {
  await apiFetch(`/auth/huella/dispositivos/${encodeURIComponent(id)}`, { method: 'DELETE' });
  try {
    for (const clave of Object.keys(localStorage).filter((key) => key.startsWith(CLAVE_DISPOSITIVO))) {
      const registro = registroLocal(clave.slice(CLAVE_DISPOSITIVO.length));
      if (registro?.id === id) localStorage.removeItem(clave);
    }
  } catch { /* La credencial ya fue revocada en el servidor. */ }
}

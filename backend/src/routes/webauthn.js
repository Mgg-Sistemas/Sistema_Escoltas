import crypto from 'node:crypto';
import { Router } from 'express';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import { config } from '../config.js';
import { supabase } from '../lib/supabase.js';
import { audit } from '../lib/audit.js';
import { ApiError } from '../lib/errors.js';
import { asyncHandler, ok } from '../lib/http.js';

const RP_NAME = 'SISTEMA ESCOLTAS';
const CHALLENGE_TTL_MS = 5 * 60_000;
const SIN_HUELLA_MSG = 'No hay huella activa en este equipo para ese usuario. Entra con tu contraseña y actívala desde Mi cuenta.';
const NO_VERIFICA_MSG = 'No se pudo verificar la huella. Reintenta.';

function hashDispositivo(token) {
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token)
    ? crypto.createHash('sha256').update(token).digest('hex')
    : null;
}

function credencialDelDispositivo(credenciales, token) {
  const hash = hashDispositivo(token);
  return hash ? credenciales.find((credencial) => credencial.dispositivo_hash === hash) : undefined;
}

function resolverRp(req) {
  const originHeader = req.get('origin') || '';
  if (!originHeader) return null;
  let parsed;
  try {
    parsed = new URL(originHeader);
  } catch {
    return null;
  }

  const permitidos = new Set([
    config.appUrl,
    ...(config.corsOrigin === '*'
      ? []
      : config.corsOrigin.split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean)),
    'https://sistemaescoltas.com',
    'https://www.sistemaescoltas.com',
  ]);

  const esLocal =
    (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
    /^(localhost|127\.0\.0\.1|\d{1,3}(?:\.\d{1,3}){3})$/.test(parsed.hostname);

  const origenNormalizado = parsed.origin.replace(/\/$/, '');
  if (!permitidos.has(origenNormalizado) && !esLocal && config.corsOrigin !== '*') {
    return null;
  }

  return { origin: parsed.origin, rpID: parsed.hostname };
}

const claveCreds = (userId) => `webauthn.creds.${userId}`;
const claveChallenge = (kind, key) => `webauthn.chal.${kind}.${key}`;

async function leerCreds(userId) {
  const { data, error } = await supabase
    .from('ajustes_sistema')
    .select('valor')
    .eq('clave', claveCreds(userId))
    .maybeSingle();
  if (error || !data?.valor) return [];
  try {
    const parsed = JSON.parse(data.valor);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function guardarCreds(userId, lista, actorId = userId) {
  const { error } = await supabase.from('ajustes_sistema').upsert(
    {
      clave: claveCreds(userId),
      valor: JSON.stringify(lista),
      categoria: 'seguridad_webauthn',
      tipo: 'texto',
      publico: false,
      editable: false,
      updated_by: actorId,
    },
    { onConflict: 'clave' },
  );
  if (error) throw new ApiError(500, 'No se pudo guardar la credencial biométrica.');
}

async function guardarChallenge(kind, key, challenge, actorId = null) {
  const payload = {
    challenge,
    expires_at: new Date(Date.now() + CHALLENGE_TTL_MS).toISOString(),
    created_at: new Date().toISOString(),
  };
  const { error } = await supabase.from('ajustes_sistema').upsert(
    {
      clave: claveChallenge(kind, key),
      valor: JSON.stringify(payload),
      categoria: 'seguridad_webauthn',
      tipo: 'texto',
      publico: false,
      editable: false,
      ...(actorId ? { updated_by: actorId } : {}),
    },
    { onConflict: 'clave' },
  );
  if (error) throw new ApiError(500, 'No se pudo iniciar la verificación biométrica.');
}

/** Consumo atómico del reto (DELETE ... RETURNING) para impedir reuso o carreras. */
async function consumirChallenge(kind, key) {
  const { data, error } = await supabase
    .from('ajustes_sistema')
    .delete()
    .eq('clave', claveChallenge(kind, key))
    .select('valor')
    .maybeSingle();
  if (error || !data?.valor) return null;
  try {
    const parsed = JSON.parse(data.valor);
    if (!parsed?.challenge || !parsed?.expires_at) return null;
    if (new Date(parsed.expires_at).getTime() < Date.now()) return 'EXPIRADO';
    return parsed.challenge;
  } catch {
    return null;
  }
}

async function resolverUsuarioPorLogin(identificador) {
  const buscado = String(identificador || '').trim();
  if (!buscado) return null;

  const esCorreo = buscado.includes('@');
  const { data: perfilPorUsuario } = await supabase
    .from('profiles')
    .select('id, usuario, email, active')
    .ilike(esCorreo ? 'email' : 'usuario', buscado)
    .maybeSingle();

  if (perfilPorUsuario) return perfilPorUsuario;

  // Respaldo por full_name si escribió nombre visible
  const { data: perfilPorNombre } = await supabase
    .from('profiles')
    .select('id, usuario, email, active')
    .ilike('full_name', buscado)
    .maybeSingle();

  return perfilPorNombre ?? null;
}

/* ============================================================
   RUTAS PÚBLICAS (Login con huella sin sesión previa)
   ============================================================ */
export const webauthnPublicRouter = Router();

webauthnPublicRouter.post(
  '/login-options',
  asyncHandler(async (req, res) => {
    const rp = resolverRp(req);
    if (!rp) throw new ApiError(403, 'Origen no permitido para acceso biométrico.');

    const identificador = String(req.body?.usuario || req.body?.email || '').trim();
    if (!identificador) throw new ApiError(400, 'Escribe tu usuario para entrar con huella.');

    const perfil = await resolverUsuarioPorLogin(identificador);
    if (!perfil || perfil.active === false) {
      throw new ApiError(400, SIN_HUELLA_MSG);
    }

    const cred = credencialDelDispositivo(await leerCreds(perfil.id), req.body?.tokenDispositivo);
    if (!cred) throw new ApiError(400, SIN_HUELLA_MSG);

    const opts = await generateAuthenticationOptions({
      rpID: rp.rpID,
      allowCredentials: [{ id: cred.credential_id, transports: Array.isArray(cred.transports) ? cred.transports : undefined }],
      userVerification: 'required',
    });

    await guardarChallenge('login', perfil.id + '.' + cred.id, opts.challenge, perfil.id);
    return ok(res, opts);
  }),
);

webauthnPublicRouter.post(
  '/login-verify',
  asyncHandler(async (req, res) => {
    const rp = resolverRp(req);
    if (!rp) throw new ApiError(403, 'Origen no permitido para acceso biométrico.');

    const identificador = String(req.body?.usuario || req.body?.email || '').trim();
    const response = req.body?.response;
    if (!identificador || !response) {
      throw new ApiError(400, 'Faltan datos de verificación biométrica.');
    }

    const perfil = await resolverUsuarioPorLogin(identificador);
    if (!perfil || perfil.active === false) {
      throw new ApiError(401, NO_VERIFICA_MSG);
    }

    const creds = await leerCreds(perfil.id);
    const cred = credencialDelDispositivo(creds, req.body?.tokenDispositivo);
    if (!cred || cred.credential_id !== response.id) throw new ApiError(401, NO_VERIFICA_MSG);
    const credIdx = creds.indexOf(cred);
    const expectedChallenge = await consumirChallenge('login', perfil.id + '.' + cred.id);
    if (!expectedChallenge) {
      throw new ApiError(400, 'No hay un inicio biométrico en curso. Reintenta.');
    }
    if (expectedChallenge === 'EXPIRADO') {
      throw new ApiError(400, 'El inicio biométrico expiró. Reintenta.');
    }

    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge,
        expectedOrigin: rp.origin,
        expectedRPID: rp.rpID,
        credential: {
          id: cred.credential_id,
          publicKey: isoBase64URL.toBuffer(cred.public_key),
          counter: Number(cred.counter) || 0,
          transports: Array.isArray(cred.transports) ? cred.transports : undefined,
        },
        requireUserVerification: true,
      });
    } catch {
      throw new ApiError(401, NO_VERIFICA_MSG);
    }

    if (!verification.verified) throw new ApiError(401, NO_VERIFICA_MSG);

    creds[credIdx] = {
      ...cred,
      counter: verification.authenticationInfo.newCounter,
      last_used_at: new Date().toISOString(),
    };
    await guardarCreds(perfil.id, creds, perfil.id);

    const { data: link, error: linkErr } = await supabase.auth.admin.generateLink({
      type: 'magiclink',
      email: perfil.email,
    });
    if (linkErr || !link?.properties?.hashed_token) {
      throw new ApiError(500, 'No se pudo emitir la sesión tras validar la huella.');
    }

    await audit({
      tabla: 'profiles',
      operacion: 'LOGIN_HUELLA',
      registro_id: perfil.id,
      cambios: { device_label: cred.device_label || 'Equipo' },
      usuario_id: perfil.id,
    });

    return ok(res, {
      token_hash: link.properties.hashed_token,
      email: perfil.email,
      usuario: perfil.usuario || identificador,
    });
  }),
);

/* ============================================================
   RUTAS PROTEGIDAS (Registro y gestión de dispositivos del usuario)
   ============================================================ */
export const webauthnRouter = Router();

webauthnRouter.get(
  '/dispositivos',
  asyncHandler(async (req, res) => {
    const creds = await leerCreds(req.user.id);
    const lista = creds
      .map((c) => ({
        id: c.id,
        device_label: c.device_label || 'Equipo',
        created_at: c.created_at,
        last_used_at: c.last_used_at ?? null,
      }))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return ok(res, lista);
  }),
);

webauthnRouter.delete(
  '/dispositivos/:id',
  asyncHandler(async (req, res) => {
    const creds = await leerCreds(req.user.id);
    const siguientes = creds.filter((c) => c.id !== req.params.id);
    if (siguientes.length === creds.length) {
      throw new ApiError(404, 'Dispositivo biométrico no encontrado.');
    }
    await guardarCreds(req.user.id, siguientes, req.user.id);
    await audit({
      tabla: 'profiles',
      operacion: 'ELIMINAR_HUELLA',
      registro_id: req.user.id,
      cambios: { dispositivo_id: req.params.id },
      usuario_id: req.user.id,
    });
    return ok(res, { eliminado: true });
  }),
);

webauthnRouter.post(
  '/register-options',
  asyncHandler(async (req, res) => {
    const rp = resolverRp(req);
    if (!rp) throw new ApiError(403, 'Origen no permitido para registrar huella.');

    const creds = await leerCreds(req.user.id);
    const nombreVisible = req.user.usuario || req.user.full_name || req.user.email || req.user.id;

    const opts = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: rp.rpID,
      userID: new TextEncoder().encode(req.user.id),
      userName: String(nombreVisible),
      userDisplayName: String(req.user.full_name || nombreVisible),
      attestationType: 'none',
      excludeCredentials: creds.filter((c) => c.dispositivo_hash).map((c) => ({
        id: c.credential_id,
        transports: Array.isArray(c.transports) ? c.transports : undefined,
      })),
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
    });

    await guardarChallenge('register', req.user.id, opts.challenge, req.user.id);
    return ok(res, opts);
  }),
);

webauthnRouter.post(
  '/register-verify',
  asyncHandler(async (req, res) => {
    const rp = resolverRp(req);
    if (!rp) throw new ApiError(403, 'Origen no permitido para registrar huella.');

    const response = req.body?.response;
    const dispositivoHash = hashDispositivo(req.body?.tokenDispositivo);
    if (!response || !dispositivoHash) throw new ApiError(400, 'Faltan los datos del autenticador o del equipo.');

    const expectedChallenge = await consumirChallenge('register', req.user.id);
    if (!expectedChallenge) {
      throw new ApiError(400, 'No hay un registro de huella en curso. Reintenta.');
    }
    if (expectedChallenge === 'EXPIRADO') {
      throw new ApiError(400, 'El registro de huella expiró. Reintenta.');
    }

    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response,
        expectedChallenge,
        expectedOrigin: rp.origin,
        expectedRPID: rp.rpID,
        requireUserVerification: true,
      });
    } catch {
      throw new ApiError(400, 'No se pudo verificar la huella. Reintenta.');
    }

    if (!verification.verified || !verification.registrationInfo) {
      throw new ApiError(400, 'La huella no pudo verificarse.');
    }

    const cred = verification.registrationInfo.credential;
    const transports = response?.response?.transports ?? cred.transports ?? null;
    const deviceLabel = String(req.body?.deviceLabel || 'Equipo').trim().slice(0, 80) || 'Equipo';
    const ahora = new Date().toISOString();

    const creds = await leerCreds(req.user.id);
    const existente = creds.findIndex((c) => c.credential_id === cred.id);
    const nuevoRegistro = {
      id: existente >= 0 ? creds[existente].id : crypto.randomUUID(),
      credential_id: cred.id,
      dispositivo_hash: dispositivoHash,
      public_key: isoBase64URL.fromBuffer(cred.publicKey),
      counter: cred.counter ?? 0,
      transports,
      device_label: deviceLabel,
      created_at: existente >= 0 ? creds[existente].created_at : ahora,
      last_used_at: existente >= 0 ? creds[existente].last_used_at : null,
    };

    if (existente >= 0) creds[existente] = nuevoRegistro;
    else creds.push(nuevoRegistro);

    await guardarCreds(req.user.id, creds, req.user.id);
    await audit({
      tabla: 'profiles',
      operacion: 'REGISTRAR_HUELLA',
      registro_id: req.user.id,
      cambios: { device_label: deviceLabel },
      usuario_id: req.user.id,
    });

    return ok(res, { registrado: true, id: nuevoRegistro.id, device_label: deviceLabel });
  }),
);

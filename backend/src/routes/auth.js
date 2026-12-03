import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { config } from '../config.js';
import { supabase } from '../lib/supabase.js';
import { ajusteBooleano } from '../lib/ajustes.js';
import { audit } from '../lib/audit.js';
import { asyncHandler, ok } from '../lib/http.js';
import { validate } from '../middleware/validate.js';
import { esquemaResolverUsuario, esquemaClaveNueva } from '../schemas.js';

import { ApiError, mapSupabaseError } from '../lib/errors.js';
import { coincideRespuesta, digest, normalizarCodigo, prepararRespuesta, PREGUNTAS } from '../lib/recuperacionSeguridad.js';

const esquemaSecreto = z.object({
  pregunta: z.enum(PREGUNTAS),
  respuesta: z.string().trim().min(2).max(120),
  codigo: z.string().max(80).refine((v) => /^[A-F0-9]{32}$/.test(normalizarCodigo(v))),
});
const esquemaAltaSecreto = esquemaSecreto.extend({ confirmacionRespuesta: z.string().max(120) })
  .refine((v) => v.respuesta === v.confirmacionRespuesta.trim(), { message: 'Las respuestas no coinciden.' });
const esquemaEditarSecreto = esquemaSecreto.partial({ codigo: true }).extend({
  confirmacionRespuesta: z.string().max(120),
  claveActual: z.string().min(1).max(128),
}).refine((v) => v.respuesta === v.confirmacionRespuesta.trim(), { message: 'Las respuestas no coinciden.' });
const esquemaRecuperacion = esquemaSecreto.extend({
  usuario: z.string().trim().min(1).max(120),
  clave: z.string().min(8).max(128),
  confirmacion: z.string().max(128),
}).refine((v) => v.clave === v.confirmacion, { message: 'Las contraseñas no coinciden.' });

async function comprobarSecreto(usuarioId) {
  const { data, error } = await supabase.from('recuperacion_seguridad').select('pregunta,sal,usado_at,codigo_hash')
    .eq('usuario_id', usuarioId).maybeSingle();
  if (error) throw mapSupabaseError(error, 'No se pudo consultar la configuración de recuperación.');
  return data;
}

/** Rutas públicas: no requieren token (se montan antes de authenticate). */
export const authPublicRouter = Router();

/**
 * Resuelve el usuario visible al correo interno de Auth. El frontend lo usa
 * como respaldo de la RPC anónima; la respuesta no revela otros perfiles.
 */
authPublicRouter.post(
  '/resolver-usuario',
  validate(esquemaResolverUsuario),
  asyncHandler(async (req, res) => {
    const usuario = req.body.usuario.trim();
    let email = null;

    // Vía principal: RPC de la migración de login por usuario.
    const { data, error } = await supabase.rpc('auth_usuario_a_email', {
      p_usuario: usuario,
    });
    if (error && !/does not exist|pgrst202|function/i.test(error.message ?? '')) throw error;
    email = data ?? null;

    // Respaldo para bases donde aún no se aplicó la migración: el nombre visible.
    if (!email) {
      const consultas = [
        () => supabase.from('profiles').select('email').ilike('usuario', usuario).maybeSingle(),
        () => supabase.from('profiles').select('email').ilike('full_name', usuario).maybeSingle(),
      ];
      for (const consultar of consultas) {
        try {
          const { data: perfil, error: perfilError } = await consultar();
          if (!perfilError && perfil?.email) {
            email = perfil.email;
            break;
          }
        } catch {
          // La columna `usuario` puede no existir todavía; se prueba la siguiente.
        }
      }
    }

    // Último respaldo: si la base aún no tiene tablas, buscar en Supabase Auth.
    if (!email) {
      const { data: usuariosAuth } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const buscado = usuario.toLowerCase();
      const coincide = (usuariosAuth?.users ?? []).find((candidate) => {
        const meta = candidate.user_metadata ?? {};
        return [meta.usuario, meta.full_name, meta.name, candidate.email?.split('@')[0]]
          .filter(Boolean)
          .some((valor) => String(valor).toLowerCase() === buscado);
      });
      email = coincide?.email ?? null;
    }

    return ok(res, { email: email ? String(email).toLowerCase() : null });
  }),
);

/** Configuración pública para mostrar u ocultar "Mantener la sesión activa". */
authPublicRouter.get(
  '/configuracion-sesion',
  asyncHandler(async (_req, res) => {
    const permitido = await ajusteBooleano('permitir_mantener_sesion', true);
    return ok(res, { permitir_mantener_sesion: permitido });
  }),
);

/** Entrega configuración pública del cliente (Supabase anon key) si no fue compilada en el bundle */
authPublicRouter.get(
  '/config',
  asyncHandler(async (_req, res) => {
    return ok(res, {
      supabaseUrl: config.supabaseUrl,
      supabaseAnonKey: config.anonKey,
    });
  }),
);

authPublicRouter.post('/recuperar', validate(esquemaRecuperacion), asyncHandler(async (req, res) => {
  const { pregunta, respuesta, codigo, clave } = req.body;
  const usuario = req.body.usuario.normalize('NFKC').toLocaleLowerCase('es');
  const falla = () => new ApiError(400, 'No se pudo verificar la recuperación. Revisa tus datos o contacta al administrador.');
  if (!await ajusteBooleano('permitir_recuperacion', true)) throw falla();

  const { data: permitido, error: errorIntento } = await supabase.rpc('registrar_intento_recuperacion', { p_clave: digest(usuario) });
  if (errorIntento) throw mapSupabaseError(errorIntento, 'No se pudo iniciar la recuperación.');
  if (!permitido) throw new ApiError(429, 'Demasiados intentos. Vuelve a intentarlo en 15 minutos.');

  const { data: perfil, error: errorPerfil } = await supabase.from('profiles').select('id,active')
    .ilike('usuario', usuario.replace(/[\\%_]/g, '\\$&')).maybeSingle();
  if (errorPerfil) throw mapSupabaseError(errorPerfil, 'No se pudo verificar la recuperación.');
  let datos = null;
  if (perfil?.active) {
    const { data, error } = await supabase.from('recuperacion_seguridad').select('pregunta,sal,respuesta_hash,codigo_hash,usado_at')
      .eq('usuario_id', perfil.id).maybeSingle();
    if (error) throw mapSupabaseError(error, 'No se pudo verificar la recuperación.');
    datos = data;
  }
  if (!await coincideRespuesta(datos, pregunta, respuesta, codigo)) throw falla();

  const { data: reservado, error: errorReserva } = await supabase.from('recuperacion_seguridad')
    .update({ usado_at: new Date().toISOString() }).eq('usuario_id', perfil.id)
    .eq('codigo_hash', datos.codigo_hash).eq('sal', datos.sal).is('usado_at', null).select('usuario_id').maybeSingle();
  if (errorReserva) throw mapSupabaseError(errorReserva, 'No se pudo confirmar la recuperación.');
  if (!reservado) throw falla();

  const { error } = await supabase.auth.admin.updateUserById(perfil.id, { password: clave });
  if (error) throw new ApiError(503, 'No se pudo actualizar la contraseña. Contacta al administrador para continuar.');
  await audit({ tabla: 'profiles', operacion: 'RECUPERAR_CLAVE', registro_id: perfil.id, usuario_id: perfil.id });
  return ok(res, { message: 'Contraseña actualizada. Inicia sesión y guarda un nuevo código de recuperación.' });
}));

/** Rutas protegidas: requieren token válido. */
export const authRouter = Router();

authRouter.get('/pregunta-seguridad', asyncHandler(async (req, res) => {
  const datos = await comprobarSecreto(req.user.id);
  res.set('Cache-Control', 'no-store');
  return ok(res, { requiereConfiguracion: !datos || Boolean(datos.usado_at), pregunta: datos?.pregunta ?? null });
}));

authRouter.patch('/pregunta-seguridad', validate(esquemaEditarSecreto), asyncHandler(async (req, res) => {
  const { id, email, must_change_password } = req.user;
  if (must_change_password || !email) throw new ApiError(403, 'Completa la configuración de tu cuenta primero.');

  const { pregunta, respuesta, codigo, claveActual } = req.body;
  const verificador = createClient(config.supabaseUrl, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: verificacion, error: errorClave } = await verificador.auth.signInWithPassword({ email, password: claveActual });
  if (verificacion?.session) await verificador.auth.signOut({ scope: 'local' });
  if (errorClave?.status === 429) throw new ApiError(429, 'Demasiados intentos. Intenta más tarde.');
  if (errorClave && (!errorClave.status || errorClave.status >= 500)) throw new ApiError(503, 'No se pudo verificar la contraseña actual.');
  if (errorClave || verificacion?.user?.id !== id) throw new ApiError(403, 'La contraseña actual es incorrecta.');

  const previo = await comprobarSecreto(id);
  const requiereCodigo = !previo || Boolean(previo.usado_at);
  if (requiereCodigo !== Boolean(codigo)) throw new ApiError(409, 'La configuración cambió. Vuelve a abrir el formulario.');
  const valores = { pregunta, ...await prepararRespuesta(respuesta), usado_at: null,
    ...(codigo ? { codigo_hash: digest(normalizarCodigo(codigo)) } : {}) };
  let consulta;
  if (previo) {
    consulta = supabase.from('recuperacion_seguridad').update(valores).eq('usuario_id', id).eq('sal', previo.sal);
    consulta = previo.usado_at ? consulta.eq('usado_at', previo.usado_at) : consulta.is('usado_at', null);
  } else {
    consulta = supabase.from('recuperacion_seguridad').insert({ ...valores, usuario_id: id });
  }
  const { data, error } = await consulta.select('usuario_id').maybeSingle();
  if (error || !data) throw new ApiError(409, 'No se pudo guardar la configuración. Vuelve a abrir el formulario.');
  await audit({ tabla: 'profiles', operacion: 'ACTUALIZAR_PREGUNTA_SEGURIDAD', registro_id: id, usuario_id: id });
  return ok(res, { configurada: true });
}));

authRouter.post('/pregunta-seguridad', validate(esquemaAltaSecreto), asyncHandler(async (req, res) => {
  const previo = await comprobarSecreto(req.user.id);
  const { pregunta, respuesta, codigo } = req.body;
  const codigoHash = digest(normalizarCodigo(codigo));
  if (previo && !previo.usado_at) {
    if (previo.codigo_hash === codigoHash) return ok(res, { configurada: true });
    throw new ApiError(409, 'La cuenta ya tiene un código de recuperación activo.');
  }
  const valores = { pregunta, ...await prepararRespuesta(respuesta), codigo_hash: codigoHash, usado_at: null };
  const consulta = previo
    ? supabase.from('recuperacion_seguridad').update(valores).eq('usuario_id', req.user.id).eq('usado_at', previo.usado_at)
    : supabase.from('recuperacion_seguridad').insert({ ...valores, usuario_id: req.user.id });
  const { data, error } = await consulta.select('usuario_id').maybeSingle();
  if (error || !data) throw new ApiError(409, 'No se pudo guardar la configuración. Vuelve a abrir el formulario.');
  return ok(res, { configurada: true });
}));

/** Cambia la contraseña desde el backend (service-role) y libera el bloqueo. */
authRouter.post(
  '/cambiar-clave',
  validate(esquemaClaveNueva),
  asyncHandler(async (req, res) => {
    if (req.user.must_change_password && !await comprobarSecreto(req.user.id)) {
      throw new ApiError(400, 'Configura la pregunta y el código de recuperación antes de cambiar la clave temporal.');
    }
    const { error } = await supabase.auth.admin.updateUserById(req.user.id, {
      password: req.body.clave,
      user_metadata: { cambio_clave_forzado: true },
    });
    if (error) throw error;

    // Si la base aún no tiene las migraciones, la clave ya quedó cambiada en Auth.
    try {
      const { error: perfilError } = await supabase
        .from('profiles')
        .update({ must_change_password: false, cambio_clave_at: new Date().toISOString() })
        .eq('id', req.user.id);
      if (perfilError) throw perfilError;

      await audit({
        tabla: 'profiles',
        operacion: 'CAMBIAR_CLAVE',
        registro_id: req.user.id,
        cambios: { must_change_password: false },
        usuario_id: req.user.id,
      });
    } catch (errorPerfil) {
      console.warn('[Auth] No se pudo actualizar el perfil tras cambiar la clave:', errorPerfil.message);
    }

    return ok(res, { message: 'Contraseña actualizada correctamente.' });
  }),
);

/**
 * Confirma el cambio cuando el frontend ya actualizó la contraseña con
 * `supabase.auth.updateUser` (flujo de correo de restablecimiento).
 */
authRouter.post(
  '/clave-confirmada',
  asyncHandler(async (req, res) => {
    if (req.user.must_change_password && !await comprobarSecreto(req.user.id)) {
      throw new ApiError(400, 'Configura la pregunta y el código de recuperación antes de confirmar la clave.');
    }
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ must_change_password: false, cambio_clave_at: new Date().toISOString() })
        .eq('id', req.user.id);
      if (error) throw error;

      await audit({
        tabla: 'profiles',
        operacion: 'CONFIRMAR_CLAVE',
        registro_id: req.user.id,
        cambios: { must_change_password: false },
        usuario_id: req.user.id,
      });
    } catch (errorPerfil) {
      console.warn('[Auth] No se pudo confirmar el perfil tras el cambio de clave:', errorPerfil.message);
    }

    return ok(res, { message: 'Contraseña confirmada.' });
  }),
);

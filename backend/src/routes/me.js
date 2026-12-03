import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { asyncHandler, ok } from '../lib/http.js';
import { ApiError, mapSupabaseError } from '../lib/errors.js';
import { requireRole } from '../middleware/auth.js';

const router = Router();

async function verificarLecturaEscolta(modulo) {
  const { data, error } = await supabase.from('roles_permisos').select('permisos').eq('role', 'escolta').maybeSingle();
  if (error) throw mapSupabaseError(error, 'No se pudieron verificar los permisos.');
  const permiso = data?.permisos?.[modulo];
  if (!permiso?.lectura && !permiso?.full) throw new ApiError(403, 'Tu rol no tiene acceso a esta sección.');
}

router.get('/directorio', requireRole('escolta'), asyncHandler(async (req, res) => {
  await verificarLecturaEscolta('escoltas');
  const directorio = [];
  const pagina = 500;
  for (let inicio = 0; ; inicio += pagina) {
    const { data, error } = await supabase.from('escoltas')
      .select('id,nombres,apellidos,codigo,notas')
      .eq('estado', 'activo')
      .order('nombres').order('apellidos').order('id').range(inicio, inicio + pagina - 1);
    if (error) throw mapSupabaseError(error, 'No se pudo consultar el directorio de personal.');
    for (const ficha of data) {
      if (ficha.notas?.includes('[PAPELERA:true]')) continue;
      const equipo = ficha.notas?.match(/\[CAT:([^\]]+)\]/)?.[1]
        || (ficha.codigo?.startsWith('SEG') ? 'seguridad' : ficha.codigo?.startsWith('CHO') ? 'chofer' : 'escolta');
      directorio.push({ id: ficha.id, nombre: [ficha.nombres, ficha.apellidos].filter(Boolean).join(' '), equipo });
    }
    if (data.length < pagina) break;
  }
  res.set('Cache-Control', 'no-store');
  return ok(res, directorio);
}));

router.get('/turnos', requireRole('escolta'), asyncHandler(async (req, res) => {
  await verificarLecturaEscolta('distribucion');
  const { data, error } = await supabase.from('asignaciones')
    .select('id,fecha_inicio,fecha_fin,estado,clientes(nombre),turnos(nombre)')
    .eq('escolta_id', req.user.escolta_id).order('fecha_inicio', { ascending: false }).limit(100);
  if (error) throw mapSupabaseError(error, 'No se pudieron consultar tus turnos.');
  return ok(res, data);
}));

router.get('/anticipos', requireRole('escolta'), asyncHandler(async (req, res) => {
  await verificarLecturaEscolta('rrhh');
  const { data: escolta, error: errorEscolta } = await supabase.from('escoltas').select('cedula')
    .eq('id', req.user.escolta_id).single();
  if (errorEscolta) throw mapSupabaseError(errorEscolta, 'No se pudo consultar tu ficha.');
  const cedula = String(escolta?.cedula ?? '').trim();
  if (!cedula) return ok(res, []);
  const { data: ficha, error: errorFicha } = await supabase.from('personal').select('id').eq('cedula', cedula).maybeSingle();
  if (errorFicha) throw mapSupabaseError(errorFicha, 'No se pudo consultar tu ficha de RR. HH.');
  if (!ficha) return ok(res, []);
  const { data, error } = await supabase.from('anticipos_prestamos')
    .select('id,tipo,estado,moneda,monto_total,saldo_pendiente,cuotas,created_at')
    .eq('personal_id', ficha.id).order('created_at', { ascending: false }).limit(100);
  if (error) throw mapSupabaseError(error, 'No se pudieron consultar tus anticipos.');
  return ok(res, data);
}));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { data: perfil, error } = await supabase
      .from('profiles')
      .select('id, usuario, full_name, email, role, active, avatar_url, phone, must_change_password, cambio_clave_at')
      .eq('id', req.user.id)
      .single();

    if (error) throw mapSupabaseError(error, 'No fue posible consultar tu perfil.');

    const { data: escolta, error: errorEscolta } = await supabase
      .from('escoltas')
      .select('*')
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (errorEscolta) throw mapSupabaseError(errorEscolta, 'No fue posible consultar los datos del escolta.');

    const { data: matriz, error: errorMatriz } = await supabase
      .from('roles_permisos')
      .select('permisos,vistas_telefono,solo_telefono')
      .eq('role', perfil.role)
      .maybeSingle();
    if (errorMatriz) throw mapSupabaseError(errorMatriz, 'No fue posible consultar la matriz de permisos.');

    res.set('Cache-Control', 'no-store');
    return ok(res, {
      ...perfil,
      must_change_password: perfil.must_change_password !== false,
      permisos: matriz?.permisos ?? {},
      vistas_telefono: matriz?.vistas_telefono ?? [],
      solo_telefono: matriz?.solo_telefono ?? false,
      escolta: escolta ?? null,
    });
  })
);

router.patch('/', asyncHandler(async (req, res) => {
  const { nombre, usuario, telefono, avatar_url } = req.body ?? {};
  const cambios = {};
  for (const [campo, valor, etiqueta] of [['full_name', nombre, 'nombre'], ['usuario', usuario, 'usuario']]) {
    if (valor === undefined) continue;
    if (typeof valor !== 'string' || !valor.trim() || valor.trim().length > 120
      || /[\p{Cc}]/u.test(valor)) throw new ApiError(400, `Indica un ${etiqueta} válido.`);
    cambios[campo] = valor.trim();
  }

  if (telefono !== undefined) {
    if (typeof telefono !== 'string') throw new ApiError(400, 'Indica un teléfono válido.');
    const limpio = telefono.trim();
    if (limpio && (!/^\+?[0-9 ()-]{7,20}$/.test(limpio) || limpio.replace(/\D/g, '').length < 7)) {
      throw new ApiError(400, 'Indica un teléfono válido.');
    }
    cambios.phone = limpio || null;
  }

  if (avatar_url !== undefined) {
    const prefijo = 'storage:fotos/' + req.user.id + '/';
    if (avatar_url !== null && (typeof avatar_url !== 'string' || !avatar_url.startsWith(prefijo)
      || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|webp|avif)$/i.test(avatar_url.slice(prefijo.length)))) {
      throw new ApiError(400, 'Selecciona una foto de tu cuenta.');
    }
    cambios.avatar_url = avatar_url;
  }
  if (!Object.keys(cambios).length) throw new ApiError(400, 'Indica un dato para actualizar.');

  const { data, error } = await supabase.from('profiles').update(cambios)
    .eq('id', req.user.id).select('id,usuario,full_name,phone,avatar_url').single();
  if (error?.code === '23505') throw new ApiError(409, 'Ese nombre de usuario ya está en uso.');
  if (error) throw mapSupabaseError(error, 'No se pudo guardar tu perfil.');
  return ok(res, data);
}));

export default router;

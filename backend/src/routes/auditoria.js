import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { requireRole } from '../middleware/auth.js';
import { asyncHandler, ok } from '../lib/http.js';
import { ApiError, mapSupabaseError } from '../lib/errors.js';
import { applyFilters } from '../lib/query.js';
import { describirAuditoria } from '../lib/detalleAuditoria.js';

const router = Router();

router.post('/presencia', asyncHandler(async (req, res) => {
  // El middleware global ya verificó la firma del JWT y el perfil activo.
  const token = req.get('Authorization').trim().split(/\s+/)[1];
  const { session_id: sesion } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  if (!sesion) return ok(res, null);
  const { error } = await supabase.rpc('auditoria_registrar_presencia', {
    p_usuario: req.user.id, p_sesion: sesion,
  });
  if (error) throw mapSupabaseError(error, 'No fue posible registrar la actividad.');
  return ok(res, null);
}));

function periodoPresencia(req) {
  const { desde, hasta } = req.query;
  const fechaValida = (valor) => typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)
    && Number.isFinite(Date.parse(valor)) && new Date(valor).toISOString().slice(0, 10) === valor;
  if (!fechaValida(desde) || !fechaValida(hasta) || desde > hasta) {
    throw new ApiError(400, 'Selecciona un período válido.', 'PERIODO_INVALIDO');
  }
  return { p_desde: desde, p_hasta: hasta };
}

router.get('/presencia/:usuario', requireRole('admin'), asyncHandler(async (req, res) => {
  const usuario = req.params.usuario;
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(usuario)) {
    throw new ApiError(400, 'Usuario inválido.', 'USUARIO_INVALIDO');
  }
  const periodo = periodoPresencia(req);
  const filas = [];
  const limite = 500;
  for (let offset = 0; ; offset += limite) {
    const { data, error } = await supabase.rpc('auditoria_actividad_diaria', { ...periodo, p_usuario: usuario })
      .order('fecha', { ascending: false }).range(offset, offset + limite - 1);
    if (error) throw mapSupabaseError(error, 'No fue posible consultar la actividad diaria.');
    filas.push(...data);
    if (data.length < limite) return ok(res, filas);
  }
}));

router.get('/presencia', requireRole('admin'), asyncHandler(async (req, res) => {
  const periodo = periodoPresencia(req);
  const filas = [];
  const limite = 500;
  for (let offset = 0; ; offset += limite) {
    const { data, error } = await supabase.rpc('auditoria_resumen_presencia', periodo)
      .order('usuario_id').range(offset, offset + limite - 1);
    if (error) throw mapSupabaseError(error, 'No fue posible consultar la presencia.');
    filas.push(...data);
    if (data.length < limite) return ok(res, filas);
  }
}));

router.get(
  '/',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const limite = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 100, 1), 500);
    const desplazamiento = Math.max(Number.parseInt(req.query.offset, 10) || 0, 0);

    let consulta = supabase.from('auditoria').select('*', { count: 'exact' });
    consulta = applyFilters(consulta, req.query, {
      tabla: { tipo: 'ilike' },
      operacion: { tipo: 'eq' },
      registro_id: { tipo: 'eq' },
      usuario_id: { tipo: 'eq' },
      fecha_desde: { tipo: 'gte', columna: 'created_at' },
      fecha_hasta: { tipo: 'lte', columna: 'created_at' },
    });
    if (typeof req.query.antes_id === 'string' && /^\d+$/.test(req.query.antes_id)) {
      consulta = consulta.lt('id', req.query.antes_id);
    }
    consulta = consulta.order('id', { ascending: false }).range(desplazamiento, desplazamiento + limite - 1);

    const { data, error, count } = await consulta;
    if (error) throw mapSupabaseError(error, 'No fue posible consultar la auditoría.');

    const ids = [...new Set(data.map((fila) => fila.usuario_id).filter(Boolean))];
    const nombres = new Map();
    for (let i = 0; i < ids.length; i += 100) {
      const { data: perfiles, error: errorPerfiles } = await supabase.from('profiles')
        .select('id, full_name').in('id', ids.slice(i, i + 100));
      if (errorPerfiles) throw mapSupabaseError(errorPerfiles, 'No fue posible consultar los usuarios de auditoría.');
      perfiles.forEach(({ id, full_name }) => nombres.set(id, full_name));
    }
    return ok(res, data.map(({ cambios, ...fila }) => ({
      ...fila,
      usuario_nombre: nombres.get(fila.usuario_id) ?? null,
      descripcion: describirAuditoria({ ...fila, cambios }),
    })), count ?? data.length);
  })
);

export default router;

import { Router } from 'express';
import { z } from 'zod';
import { supabase } from '../lib/supabase.js';
import { ApiError, mapSupabaseError, noEncontrado } from '../lib/errors.js';
import { asyncHandler, created, ok } from '../lib/http.js';
import { requireRole } from '../middleware/auth.js';

const router = Router({ mergeParams: true });
const banco = z.string().regex(/^\d{4}$/);
const documento = z.string().trim().regex(/^[VEJPG][- ]?\d{5,10}$/i);
const direccion = z.string().trim().regex(/^T[1-9A-HJ-NP-Za-km-z]{33}$/);
const opcional = (regla) => z.union([regla, z.literal('')]).optional();
const texto = z.string().trim().min(1).max(120);
const cuerpo = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('pago_movil'), datos: z.object({ banco, cedula: documento,
    telefono: z.string().trim().regex(/^0\d{3}[- ]?\d{7}$/) }) }),
  z.object({ tipo: z.literal('transferencia'), datos: z.object({ banco, cedula: documento,
    cuenta: z.string().transform((v) => v.replace(/[-\s]/g, '')).pipe(z.string().regex(/^\d{20}$/)),
    titular: texto, tipo_cuenta: z.enum(['corriente', 'ahorro']) }) }),
  z.object({ tipo: z.literal('binance'), datos: z.object({ nombre: opcional(texto), correo: opcional(z.email()),
    usuario: opcional(texto), binance_id: opcional(z.string().regex(/^\d{1,30}$/)), direccion: opcional(direccion) })
    .refine((v) => v.correo || v.usuario || v.binance_id, 'Indica el usuario, correo o ID de Binance.') }),
  z.object({ tipo: z.literal('trc20'), datos: z.object({ direccion }) }),
]);

router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
const tabla = () => supabase.from('datos_pago_personal');
const columnas = 'id,tipo,datos';
const idValido = (valor) => {
  const resultado = z.uuid().safeParse(valor);
  if (!resultado.success) throw noEncontrado();
  return resultado.data;
};

function validarDatos(body) {
  const entrada = cuerpo.safeParse(body);
  if (!entrada.success) {
    const campo = entrada.error.issues[0].path.at(-1);
    throw new ApiError(422, campo === 'datos' ? entrada.error.issues[0].message
      : 'Revisa el campo ' + String(campo) + ' antes de guardar.', 'DATOS_PAGO_INVALIDOS');
  }
  return entrada.data;
}

router.get('/', requireRole('admin'), asyncHandler(async (req, res) => {
  const { data, error } = await tabla().select(columnas).eq('escolta_id', idValido(req.params.id)).order('created_at');
  if (error) throw mapSupabaseError(error, 'No se pudieron consultar los datos de pago.');
  return ok(res, data);
}));

router.get('/nomina/:tipo', requireRole('admin', 'contador'), asyncHandler(async (req, res) => {
  const tipo = z.enum(['pago_movil', 'transferencia', 'binance', 'trc20']).safeParse(req.params.tipo);
  if (!tipo.success) throw noEncontrado('No se encontró el método de pago.');
  const { data, error } = await tabla().select(columnas).eq('escolta_id', idValido(req.params.id))
    .eq('tipo', tipo.data).order('created_at');
  if (error) throw mapSupabaseError(error, 'No se pudieron consultar los datos de pago.');
  return ok(res, data);
}));

router.post('/', requireRole('admin'), asyncHandler(async (req, res) => {
  const { data, error } = await tabla().insert({ ...validarDatos(req.body), escolta_id: idValido(req.params.id) })
    .select(columnas).single();
  if (error) throw mapSupabaseError(error, 'No se pudo añadir el método de pago.');
  return created(res, data);
}));

router.patch('/:metodoId', requireRole('admin'), asyncHandler(async (req, res) => {
  const { data, error } = await tabla().update(validarDatos(req.body)).eq('escolta_id', idValido(req.params.id))
    .eq('id', idValido(req.params.metodoId)).select(columnas).maybeSingle();
  if (error) throw mapSupabaseError(error, 'No se pudo actualizar el método de pago.');
  if (!data) throw noEncontrado('No se encontró el método de pago.');
  return ok(res, data);
}));

export default router;

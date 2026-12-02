import { randomUUID } from 'node:crypto';
import { raw, Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../middleware/auth.js';
import { asyncHandler, creado, ok } from '../lib/http.js';
import { ApiError, mapSupabaseError } from '../lib/errors.js';
import { supabase } from '../lib/supabase.js';

const router = Router();
const almacenamiento = supabase.storage.from('documentacion-operativa');
const tipos = new Map([
  ['application/pdf', 'pdf'], ['image/png', 'png'], ['image/jpeg', 'jpg'], ['image/webp', 'webp'],
]);
const recibirArchivo = raw({ type: [...tipos.keys()], limit: 10 * 1024 * 1024 });
const escritura = requireRole('admin');
router.use(requireRole('admin', 'supervisor'));

const nombre = z.string().trim().min(1).max(180);
const texto = (max = 500) => z.string().trim().max(max).nullish().transform((v) => v || null);
const destinatario = z.object({
  razon_social: nombre, rif: texto(35), direccion: texto(), atencion_a: texto(180), condicion: texto(180),
});
const envio = destinatario.extend({
  fecha: z.iso.date(),
  items: z.array(z.object({
    descripcion: z.string().trim().min(1).max(500),
    cantidad: z.coerce.number().int().min(1).max(999999),
  })).min(1).max(40),
  total_etiqueta: texto(80), entregado_por: texto(180), notas: texto(1200),
});
const documento = z.object({
  titulo: nombre, categoria_id: z.uuid(), referencia: texto(100),
  vencimiento: z.iso.date().nullish().transform((v) => v || null), notas: texto(1200),
});

function validar(esquema, valor) {
  const r = esquema.safeParse(valor);
  if (!r.success) throw new ApiError(400, 'Revisa los campos requeridos y el formato del formulario.', 'DOCUMENTACION_INVALIDA');
  return r.data;
}

function idDe(req) { return validar(z.uuid(), req.params.id); }

async function resultado(consulta) {
  const { data, error } = await consulta;
  if (error) throw mapSupabaseError(error, 'No se pudo completar la operación de documentación.');
  return data;
}

function encontrado(fila) {
  if (!fila) throw new ApiError(404, 'El registro no existe o ya cambió de estado.');
  return fila;
}

for (const [ruta, tabla, esquema, orden] of [
  ['/categorias', 'documentacion_categorias', z.object({ nombre: z.string().trim().min(1).max(80) }), 'nombre'],
  ['/destinatarios', 'documentacion_destinatarios', destinatario, 'razon_social'],
]) {
  router.get(ruta, asyncHandler(async (_req, res) => ok(res, await resultado(supabase.from(tabla).select('*').order(orden)))));
  router.post(ruta, escritura, asyncHandler(async (req, res) => creado(res,
    await resultado(supabase.from(tabla).insert(validar(esquema, req.body)).select().single()))));
  router.patch(ruta + '/:id', escritura, asyncHandler(async (req, res) => ok(res, encontrado(
    await resultado(supabase.from(tabla).update(validar(esquema, req.body)).eq('id', idDe(req)).select().maybeSingle())))));
  router.delete(ruta + '/:id', escritura, asyncHandler(async (req, res) => {
    encontrado(await resultado(supabase.from(tabla).delete().eq('id', idDe(req)).select('id').maybeSingle()));
    return ok(res, true);
  }));
}

function extensionValida(bytes, extension) {
  if (extension === 'pdf') return bytes.subarray(0, 5).toString() === '%PDF-';
  if (extension === 'png') return bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (extension === 'jpg') return bytes.subarray(0, 3).equals(Buffer.from([255,216,255]));
  return bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
}

async function guardarArchivo(req, carpeta) {
  const mime = req.get('content-type')?.split(';')[0].toLowerCase();
  const extension = tipos.get(mime);
  if (!extension || !Buffer.isBuffer(req.body) || !extensionValida(req.body, extension)) {
    throw new ApiError(400, 'Selecciona un PDF, JPG, PNG o WebP válido.');
  }
  const archivoNombre = z.string().trim().min(1).max(180).safeParse(req.query.nombre);
  const path = carpeta + '/' + randomUUID() + '.' + extension;
  await resultado(almacenamiento.upload(path, req.body, { contentType: mime }));
  return { path, nombre: archivoNombre.success ? archivoNombre.data : 'archivo.' + extension };
}

async function retirarArchivo(path) {
  if (!path) return;
  try {
    const { error } = await almacenamiento.remove([path]);
    if (error) console.warn('No se pudo retirar un archivo de documentación.', error.message);
  } catch (error) {
    console.warn('No se pudo retirar un archivo de documentación.', error.message);
  }
}

async function enlace(path) {
  if (!path) throw new ApiError(404, 'Este registro no tiene archivo.');
  const data = await resultado(almacenamiento.createSignedUrl(path, 120));
  return { url: data.signedUrl };
}

async function listar(tabla, orden, ascending) {
  const filas = [];
  const limite = 500;
  for (let offset = 0; ; offset += limite) {
    const lote = await resultado(supabase.from(tabla).select('*').order(orden, { ascending }).order('id')
      .range(offset, offset + limite - 1));
    filas.push(...lote);
    if (lote.length < limite) return filas;
  }
}

const docs = () => supabase.from('documentacion_archivos');
const notas = () => supabase.from('documentacion_envios');
const ahora = () => new Date().toISOString();

router.get('/archivos', asyncHandler(async (_req, res) => ok(res, await listar('documentacion_archivos', 'titulo', true))));
router.post('/archivos', escritura, asyncHandler(async (req, res) => creado(res,
  await resultado(docs().insert({ ...validar(documento, req.body), creado_por: req.user.id }).select().single()))));
router.post('/archivos/carpeta', escritura, recibirArchivo, asyncHandler(async (req, res) => {
  const ruta = validar(z.string().min(1).max(1100).refine((v) =>
    v.split('/').every((parte) => parte && parte !== '.' && parte !== '..') && !v.includes('\\')), req.query.ruta);
  const datos = validar(documento, {
    titulo: ruta.split('/').at(-1), categoria_id: req.query.categoria, notas: 'Ruta de carpeta: ' + ruta,
  });
  const id = randomUUID();
  const adjunto = await guardarArchivo(req, 'archivos/' + id);
  try {
    return creado(res, await resultado(docs().insert({
      ...datos, id, archivo_path: adjunto.path, archivo_nombre: adjunto.nombre, creado_por: req.user.id,
    }).select().single()));
  } catch (error) {
    await retirarArchivo(adjunto.path);
    throw error;
  }
}));
router.patch('/archivos/:id', escritura, asyncHandler(async (req, res) => ok(res, encontrado(await resultado(
  docs().update({ ...validar(documento, req.body), updated_at: ahora() }).eq('id', idDe(req)).select().maybeSingle())))));
router.delete('/archivos/:id', escritura, asyncHandler(async (req, res) => {
  const fila = encontrado(await resultado(docs().delete().eq('id', idDe(req)).select('archivo_path').maybeSingle()));
  await retirarArchivo(fila.archivo_path);
  return ok(res, true);
}));
router.get('/archivos/:id/enlace', asyncHandler(async (req, res) => {
  const fila = encontrado(await resultado(docs().select('archivo_path').eq('id', idDe(req)).maybeSingle()));
  return ok(res, await enlace(fila.archivo_path));
}));
router.put('/archivos/:id/archivo', escritura, recibirArchivo, asyncHandler(async (req, res) => {
  const id = idDe(req);
  const anterior = encontrado(await resultado(docs().select('archivo_path,updated_at').eq('id', id).maybeSingle()));
  const adjunto = await guardarArchivo(req, 'archivos/' + id);
  let fila;
  try {
    fila = encontrado(await resultado(docs().update({
      archivo_path: adjunto.path, archivo_nombre: adjunto.nombre, updated_at: ahora(),
    }).eq('id', id).eq('updated_at', anterior.updated_at).select().maybeSingle()));
  } catch (error) {
    await retirarArchivo(adjunto.path);
    throw error;
  }
  await retirarArchivo(anterior.archivo_path);
  return ok(res, fila);
}));

router.get('/envios', asyncHandler(async (_req, res) => ok(res, await listar('documentacion_envios', 'numero', false))));
router.post('/envios', escritura, asyncHandler(async (req, res) => creado(res,
  await resultado(notas().insert({ ...validar(envio, req.body), creado_por: req.user.id }).select().single()))));
router.patch('/envios/:id', escritura, asyncHandler(async (req, res) => ok(res, encontrado(await resultado(
  notas().update({ ...validar(envio, req.body), updated_at: ahora() })
    .eq('id', idDe(req)).eq('estado', 'emitido').select().maybeSingle())))));
router.post('/envios/:id/recibir', escritura, asyncHandler(async (req, res) => {
  const recibido_por = validar(nombre, req.body?.recibido_por);
  return ok(res, encontrado(await resultado(notas().update({
    estado: 'recibido', recibido_por, recibido_en: ahora(), updated_at: ahora(),
  }).eq('id', idDe(req)).eq('estado', 'emitido').select().maybeSingle())));
}));
router.post('/envios/:id/anular', escritura, asyncHandler(async (req, res) => {
  const anulado_motivo = validar(z.string().trim().min(1).max(500), req.body?.motivo);
  return ok(res, encontrado(await resultado(notas().update({
    estado: 'anulado', anulado_motivo, anulado_por: req.user.id, anulado_en: ahora(), updated_at: ahora(),
  }).eq('id', idDe(req)).neq('estado', 'anulado').select().maybeSingle())));
}));
router.get('/envios/:id/enlace', asyncHandler(async (req, res) => {
  const fila = encontrado(await resultado(notas().select('recibido_path').eq('id', idDe(req)).maybeSingle()));
  return ok(res, await enlace(fila.recibido_path));
}));
router.put('/envios/:id/constancia', escritura, recibirArchivo, asyncHandler(async (req, res) => {
  const id = idDe(req);
  const anterior = encontrado(await resultado(notas().select('recibido_path,updated_at').eq('id', id).eq('estado', 'recibido').maybeSingle()));
  const adjunto = await guardarArchivo(req, 'envios/' + id);
  let fila;
  try {
    fila = encontrado(await resultado(notas().update({
      recibido_path: adjunto.path, recibido_nombre: adjunto.nombre, updated_at: ahora(),
    }).eq('id', id).eq('estado', 'recibido').eq('updated_at', anterior.updated_at).select().maybeSingle()));
  } catch (error) {
    await retirarArchivo(adjunto.path);
    throw error;
  }
  await retirarArchivo(anterior.recibido_path);
  return ok(res, fila);
}));

export default router;

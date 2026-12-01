import { raw, Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { asyncHandler, creado, ok } from '../lib/http.js';
import { ApiError, mapSupabaseError } from '../lib/errors.js';
import { supabase } from '../lib/supabase.js';

const BUCKET = 'documentos-identidad';
const PREFIJO = 'personal.documento.';
const MAX_BYTES = 5 * 1024 * 1024;
const LIMITES = { pdf: 4, foto: 6 };
const BASE = [
  { id: 'ci', nombre: 'Cédula de identidad (CI)' },
  { id: 'rif', nombre: 'RIF' },
  { id: 'pasaporte', nombre: 'Pasaporte' },
  { id: 'licencias', nombre: 'Licencias' },
];
const EXTENSIONES = new Map([
  ['application/pdf', 'pdf'], ['image/jpeg', 'jpg'], ['image/png', 'png'],
  ['image/webp', 'webp'], ['image/avif', 'avif'],
]);
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const router = Router();
router.use(requireRole('admin', 'supervisor'));

let preparado;
async function prepararBucket() {
  if (!preparado) {
    preparado = (async () => {
      const leer = await supabase.storage.getBucket(BUCKET);
      if (leer.data?.public) throw new ApiError(503, 'El almacenamiento de documentos debe ser privado.');
      if (leer.data) return;
      const { error } = await supabase.storage.createBucket(BUCKET, {
        public: false, fileSizeLimit: MAX_BYTES, allowedMimeTypes: [...EXTENSIONES.keys()],
      });
      if (error) {
        const { data } = await supabase.storage.getBucket(BUCKET);
        if (!data || data.public) throw new ApiError(503, 'No fue posible habilitar el almacenamiento privado.');
      }
    })().catch((error) => { preparado = undefined; throw error; });
  }
  await preparado;
  return supabase.storage.from(BUCKET);
}

async function categorias() {
  const { data, error } = await supabase.from('ajustes_sistema').select('clave,valor').like('clave', PREFIJO + '%').order('valor');
  if (error) throw mapSupabaseError(error, 'No se pudieron consultar las categorías.');
  return [...BASE, ...data.map(({ clave, valor }) => ({ id: clave.slice(PREFIJO.length), nombre: valor }))];
}

async function expediente(id) {
  if (!UUID.test(id)) throw new ApiError(400, 'Expediente inválido.');
  const { data, error } = await supabase.from('escoltas').select('id').eq('id', id).maybeSingle();
  if (error) throw mapSupabaseError(error, 'No se pudo consultar el expediente.');
  if (!data) throw new ApiError(404, 'El expediente no existe.');
}

async function archivos(bucket, carpeta) {
  const { data, error } = await bucket.list(carpeta, { limit: 10, sortBy: { column: 'name', order: 'asc' } });
  if (error) throw new ApiError(503, 'No se pudieron consultar los archivos.');
  return data.filter(({ name }) => /^(pdf-[1-4]|foto-[1-6])$/.test(name));
}

async function contexto(req) {
  const { id, categoria } = req.params;
  await expediente(id);
  const tipo = (await categorias()).find((item) => item.id === categoria);
  if (!tipo) throw new ApiError(404, 'La categoría del documento no existe.');
  const bucket = await prepararBucket();
  return { tipo, bucket, carpeta: id + '/' + tipo.id };
}

function coincideFormato(bytes, extension) {
  if (extension === 'pdf') return bytes.subarray(0, 5).toString() === '%PDF-';
  if (extension === 'jpg') return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (extension === 'png') return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (extension === 'webp') return bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
  return bytes.subarray(4, 8).toString() === 'ftyp' && ['avif', 'avis'].includes(bytes.subarray(8, 12).toString());
}

router.get('/categorias', asyncHandler(async (_req, res) => ok(res, await categorias())));
router.post('/categorias', requireRole('admin'), asyncHandler(async (req, res) => {
  const nombre = typeof req.body?.nombre === 'string' ? req.body.nombre.trim().replace(/\s+/g, ' ') : '';
  const id = nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!id || nombre.length > 60 || !/^[\p{L}\p{M}0-9 /-]+$/u.test(nombre)) throw new ApiError(400, 'Escribe un nombre válido de hasta 60 caracteres.');
  if (BASE.some((tipo) => tipo.id === id)) throw new ApiError(409, 'La categoría ya existe.');
  const { error } = await supabase.from('ajustes_sistema').insert({
    clave: PREFIJO + id, valor: nombre, categoria: 'documentos_personal', tipo: 'texto',
    publico: false, editable: false, updated_by: req.user.id,
  });
  if (error) throw mapSupabaseError(error, 'No se pudo guardar la categoría.');
  return creado(res, { id, nombre });
}));

router.get('/:id/:categoria', asyncHandler(async (req, res) => {
  const { bucket, carpeta } = await contexto(req);
  return ok(res, (await archivos(bucket, carpeta)).map(({ name, metadata, created_at }) => ({ id: name, mime: metadata?.mimetype, fecha: created_at })));
}));

router.post('/:id/:categoria', raw({ type: [...EXTENSIONES.keys()], limit: MAX_BYTES }), asyncHandler(async (req, res) => {
  const mime = req.get('content-type')?.split(';')[0].trim().toLowerCase();
  const extension = EXTENSIONES.get(mime);
  if (!extension || !Buffer.isBuffer(req.body) || !coincideFormato(req.body, extension)) {
    throw new ApiError(400, 'Selecciona un PDF o una imagen JPG, PNG, WebP o AVIF válida.');
  }

  const { bucket, carpeta } = await contexto(req);
  const grupo = extension === 'pdf' ? 'pdf' : 'foto';
  const actuales = new Set((await archivos(bucket, carpeta)).map(({ name }) => name));
  for (let numero = 1; numero <= LIMITES[grupo]; numero++) {
    const id = grupo + '-' + numero;
    if (actuales.has(id)) continue;
    const { error } = await bucket.upload(carpeta + '/' + id, req.body, { contentType: mime, upsert: false });
    if (!error) return creado(res, { id, mime });
    if (Number(error.statusCode || error.status) !== 409 && error.message !== 'The resource already exists') {
      throw new ApiError(503, 'No se pudo guardar el archivo.');
    }
  }
  throw new ApiError(409, grupo === 'pdf' ? 'Ya hay 4 PDF en este documento.' : 'Ya hay 6 fotos en este documento.');
}));

router.get('/:id/:categoria/:archivo', asyncHandler(async (req, res) => {
  const { archivo } = req.params;
  if (!/^(pdf-[1-4]|foto-[1-6])$/.test(archivo)) throw new ApiError(404, 'Archivo no encontrado.');
  const { tipo, bucket, carpeta } = await contexto(req);
  const objeto = (await archivos(bucket, carpeta)).find(({ name }) => name === archivo);
  const mime = objeto?.metadata?.mimetype;
  if (!EXTENSIONES.has(mime)) throw new ApiError(404, 'Archivo no encontrado.');
  const { data, error } = await bucket.createSignedUrl(carpeta + '/' + archivo, 60);
  if (error) throw new ApiError(503, 'No se pudo abrir el archivo.');
  res.set('Cache-Control', 'no-store');
  return ok(res, { url: data.signedUrl, mime, nombre: tipo.nombre.replaceAll('/', '-') + '-' + archivo + '.' + EXTENSIONES.get(mime) });
}));

export default router;

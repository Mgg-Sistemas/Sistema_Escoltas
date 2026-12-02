import { crearRouterCrud } from '../lib/crud.js';
import { raw } from 'express';
import { supabase } from '../lib/supabase.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler, ok } from '../lib/http.js';
import { ApiError, mapSupabaseError, noEncontrado } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import {
  esquemaId,
  esquemaFechasPermiso,
  esquemaPermisoCrear,
  esquemaPermisoActualizar,
  esquemaPermisoEscoltaCrear,
  esquemaRevisionPermiso,
} from '../schemas.js';

/** El escolta solo ve sus propios permisos. */
function scopePermisos(consulta, req) {
  if (req.user.role === 'escolta') {
    return consulta.eq('escolta_id', req.user.escolta_id);
  }
  return consulta;
}

function rutasExtra(router) {
  const bucket = supabase.storage.from('soportes-permisos');
  const acceso = requireRole('admin', 'supervisor', 'escolta');
  const formatos = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const recibir = raw({ type: Object.keys(formatos), limit: '5mb' });
  const patronSoporte = /^(?:reposo-foto-[1-4]\.(?:jpg|png|webp)|reposo-pdf-[1-2]\.pdf)$/;

  async function verificarSoportes(req) {
    const { data, error } = await scopePermisos(supabase.from('permisos')
      .select('id,tipos_permiso(nombre)').eq('id', req.params.id), req).maybeSingle();
    if (error) throw mapSupabaseError(error, 'No se pudo verificar el permiso.');
    if (!data) throw noEncontrado('No se encontró el permiso indicado.');
    return /m[eé]dic/i.test(data.tipos_permiso?.nombre || '');
  }

  router.get('/:id/soportes', acceso, validate(esquemaId, 'params'), asyncHandler(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!await verificarSoportes(req)) return ok(res, []);
    const { data, error } = await bucket.list(req.params.id, { limit: 20 });
    if (error) throw mapSupabaseError(error, 'No se pudieron consultar los soportes.');
    const archivos = data.map(({ name, metadata }) => name + '.' + formatos[metadata?.mimetype])
      .filter((nombre) => patronSoporte.test(nombre)).map((nombre) => ({ nombre }));
    return ok(res, archivos);
  }));

  router.post('/:id/soportes', acceso, validate(esquemaId, 'params'), recibir, asyncHandler(async (req, res) => {
    if (!await verificarSoportes(req)) throw new ApiError(422, 'El permiso no admite reposos médicos.');
    const tipo = req.get('content-type')?.split(';')[0];
    const extension = formatos[tipo];
    const bytes = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const valido = extension === 'pdf' ? bytes.subarray(0, 5).toString() === '%PDF-'
      : extension === 'jpg' ? bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
      : extension === 'png' ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : extension === 'webp' && bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
    if (!valido) throw new ApiError(400, 'Adjunta un PDF, JPG, PNG o WebP válido.');
    const grupo = extension === 'pdf' ? 'pdf' : 'foto';
    const limite = grupo === 'pdf' ? 2 : 4;
    const { data, error } = await bucket.list(req.params.id, { limit: 20 });
    if (error) throw mapSupabaseError(error, 'No se pudieron verificar los soportes.');
    // Un solo formato por posición. La ruta de escritura no depende de la extensión.
    for (let i = 1; i <= limite; i += 1) {
      const nombre = `reposo-${grupo}-${i}`;
      if (data.some((objeto) => objeto.name === nombre)) continue;
      const { error: fallo } = await bucket.upload(req.params.id + '/' + nombre, bytes, { contentType: tipo, upsert: false });
      if (!fallo) return ok(res, { nombre: nombre + '.' + extension });
      if (String(fallo.statusCode) !== '409' && fallo.code !== 'Duplicate') {
        throw mapSupabaseError(fallo, 'No se pudo guardar el soporte.');
      }
    }
    throw new ApiError(409, grupo === 'pdf' ? 'El permiso admite hasta 2 PDF.' : 'El permiso admite hasta 4 fotos.');
  }));

  router.get('/:id/soportes/:archivo', acceso, asyncHandler(async (req, res) => {
    const { id, archivo } = req.params;
    if (!patronSoporte.test(archivo) || !/^[a-f0-9-]{36}$/i.test(id) || !await verificarSoportes(req)) throw noEncontrado();
    const { data, error } = await bucket.download(id + '/' + archivo.split('.')[0]);
    if (error) throw noEncontrado('No se encontró el soporte.');
    res.set({ 'Cache-Control': 'no-store', 'Content-Type': data.type, 'X-Content-Type-Options': 'nosniff' });
    return res.send(Buffer.from(await data.arrayBuffer()));
  }));
  router.get('/:id/firma', requireRole('admin', 'supervisor', 'contador', 'escolta'), validate(esquemaId, 'params'),
    asyncHandler(async (req, res) => {
      const { data: permiso, error: lectura } = await scopePermisos(supabase.from('permisos')
        .select('id,estado,fecha_inicio,fecha_fin,aprobado_por,revisor:profiles!permisos_aprobado_por_fkey(full_name)').eq('id', req.params.id), req).maybeSingle();
      if (lectura) throw mapSupabaseError(lectura, 'No se pudo verificar el permiso.');
      if (!permiso) throw noEncontrado('No se encontró el permiso indicado.');
      if (permiso.estado !== 'aprobado' || !permiso.aprobado_por) return ok(res, null);
      const { data, error } = await supabase.from('firmas_permisos').select('imagen,fecha_inicio,fecha_fin,aprobador_id')
        .eq('permiso_id', permiso.id).eq('aprobador_id', permiso.aprobado_por)
        .eq('fecha_inicio', permiso.fecha_inicio).eq('fecha_fin', permiso.fecha_fin).maybeSingle();
      if (error) throw mapSupabaseError(error, 'No se pudo consultar la firma.');
      res.setHeader('Cache-Control', 'no-store');
      return ok(res, { ...data, aprobador_nombre: permiso.revisor?.full_name ?? null });
    }));
  router.patch(
    '/:id/fechas',
    requireRole('admin', 'supervisor'),
    validate(esquemaId, 'params'),
    validate(esquemaFechasPermiso),
    asyncHandler(async (req, res) => {
      const { id } = req.params;
      const { fecha_inicio, fecha_fin, fecha_inicio_anterior, fecha_fin_anterior } = req.body;
      const { data: anterior, error: lectura } = await supabase.from('permisos')
        .select('id,escolta_id,estado,fecha_inicio,fecha_fin').eq('id', id).single();
      if (lectura) throw mapSupabaseError(lectura, 'No fue posible consultar el permiso.');
      if (!['aprobado', 'pendiente'].includes(anterior.estado) || anterior.fecha_inicio !== fecha_inicio_anterior
        || anterior.fecha_fin !== fecha_fin_anterior) throw new ApiError(409, 'El permiso cambió. Vuelve a abrir el calendario.');
      const { data: cruces, error: consulta } = await supabase.from('permisos').select('id')
        .eq('escolta_id', anterior.escolta_id).neq('id', id).in('estado', ['aprobado', 'pendiente'])
        .lte('fecha_inicio', fecha_fin).gte('fecha_fin', fecha_inicio).limit(1);
      if (consulta) throw mapSupabaseError(consulta, 'No fue posible validar las fechas.');
      if (cruces.length) throw new ApiError(409, 'Las fechas se solapan con otro permiso de este escolta.');
      const { data, error } = await supabase.from('permisos').update({ fecha_inicio, fecha_fin })
        .eq('id', id).eq('estado', anterior.estado).eq('fecha_inicio', fecha_inicio_anterior)
        .eq('fecha_fin', fecha_fin_anterior).select('*').maybeSingle();
      if (error) throw mapSupabaseError(error, 'No fue posible cambiar las fechas.');
      if (!data) throw new ApiError(409, 'El permiso cambió. Vuelve a abrir el calendario.');
      await audit({ tabla: 'permisos', operacion: 'actualizar', registro_id: id, usuario_id: req.user.id,
        cambios: { anterior: { fecha_inicio: fecha_inicio_anterior, fecha_fin: fecha_fin_anterior }, nuevo: { fecha_inicio, fecha_fin } } });
      return ok(res, data);
    })
  );

  router.patch(
    '/:id/revision',
    requireRole('admin', 'supervisor'),
    validate(esquemaId, 'params'),
    validate(esquemaRevisionPermiso),
    asyncHandler(async (req, res) => {
      const { data: permiso, error: errorLectura } = await supabase
        .from('permisos')
        .select('*')
        .eq('id', req.params.id)
        .single();

      if (errorLectura?.code === 'PGRST116') throw noEncontrado('No se encontró el permiso indicado.');
      if (errorLectura) throw mapSupabaseError(errorLectura, 'No fue posible consultar el permiso.');

      const { data, error } = await supabase
        .from('permisos')
        .update({
          estado: req.body.estado,
          notas_revision: req.body.notas_revision ?? null,
          aprobado_por: req.user.id,
          aprobado_at: new Date().toISOString(),
        })
        .eq('id', req.params.id)
        .select('*')
        .single();

      if (error) throw mapSupabaseError(error, 'No fue posible revisar el permiso.');

      await audit({
        tabla: 'permisos',
        operacion: 'revision',
        registro_id: data.id,
        cambios: {
          anterior: { estado: permiso.estado, notas_revision: permiso.notas_revision },
          nuevo: { estado: req.body.estado, notas_revision: req.body.notas_revision ?? null },
        },
        usuario_id: req.user.id,
      });

      return ok(res, data);
    })
  );
}

const router = crearRouterCrud({
  tabla: 'permisos',
  esquemaCrear: (req) =>
    req.user.role === 'escolta' ? esquemaPermisoEscoltaCrear : esquemaPermisoCrear,
  esquemaActualizar: esquemaPermisoActualizar,
  filtros: {
    escolta_id: { tipo: 'eq' },
    tipo_id: { tipo: 'eq' },
    estado: { tipo: 'eq' },
    solicitado_por: { tipo: 'eq' },
    aprobado_por: { tipo: 'eq' },
    fecha_inicio_desde: { tipo: 'gte', columna: 'fecha_inicio' },
    fecha_inicio_hasta: { tipo: 'lte', columna: 'fecha_inicio' },
    fecha_fin_desde: { tipo: 'gte', columna: 'fecha_fin' },
    fecha_fin_hasta: { tipo: 'lte', columna: 'fecha_fin' },
  },
  busqueda: ['motivo', 'notas_revision'],
  orden: {
    columna: 'fecha_inicio',
    ascendente: false,
    permitidas: ['fecha_inicio', 'fecha_fin', 'estado'],
  },
  rolesLeer: ['admin', 'supervisor', 'contador', 'escolta'],
  rolesCrear: ['admin', 'supervisor', 'escolta'],
  rolesActualizar: ['admin', 'supervisor'],
  rolesEliminar: ['admin'],
  scope: scopePermisos,
  antesCrear: (datos, req) => {
    const base = {
      ...datos,
      estado: datos.estado ?? 'pendiente',
      solicitado_por: datos.solicitado_por ?? req.user.id,
    };
    if (req.user.role === 'escolta') {
      return { ...base, escolta_id: req.user.escolta_id };
    }
    return base;
  },
  rutasExtra,
});

export default router;

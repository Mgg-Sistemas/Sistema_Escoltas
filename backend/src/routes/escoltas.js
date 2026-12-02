import { Router } from 'express';
import documentosIdentidad from './documentosIdentidad.js';
import datosPagoPersonal from './datosPagoPersonal.js';
import { supabase } from '../lib/supabase.js';
import { audit } from '../lib/audit.js';
import { ApiError, mapSupabaseError } from '../lib/errors.js';
import { asyncHandler, creado, ok, parsear } from '../lib/http.js';
import { requireRole } from '../middleware/auth.js';
import { crearRouterCrud } from '../lib/crud.js';
import {
  esquemaEscoltaCrear,
  esquemaId,
  esquemaPermisoCrear,
  esquemaEscoltaActualizar,
} from '../schemas.js';

const routerCrud = crearRouterCrud({
  tabla: 'escoltas',
  esquemaCrear: esquemaEscoltaCrear,
  esquemaActualizar: esquemaEscoltaActualizar,
  filtros: {
    user_id: { tipo: 'eq' },
    codigo: { tipo: 'ilike' },
    nombres: { tipo: 'ilike' },
    apellidos: { tipo: 'ilike' },
    cedula: { tipo: 'ilike' },
    telefono: { tipo: 'ilike' },
    grado_id: { tipo: 'eq' },
    estado: { tipo: 'eq' },
    fecha_ingreso_desde: { tipo: 'gte', columna: 'fecha_ingreso' },
    fecha_ingreso_hasta: { tipo: 'lte', columna: 'fecha_ingreso' },
  },
  busqueda: ['codigo', 'nombres', 'apellidos', 'cedula', 'telefono'],
  orden: {
    columna: 'codigo',
    ascendente: true,
    permitidas: ['codigo', 'nombres', 'apellidos', 'fecha_ingreso', 'estado'],
  },
  rolesLeer: ['admin', 'supervisor', 'contador'],
  rolesEscritura: ['admin'],
});

const router = Router();
router.use('/documentos-identidad', documentosIdentidad);
router.use('/:id/datos-pago', datosPagoPersonal);
const PREFIJO_CATEGORIA = 'personal.categoria.';
const CATEGORIAS_RESERVADAS = new Set([
  'todos', 'todos-los-equipos', 'escolta', 'escolta-vip', 'seguridad', 'seguridad-y-vigilancia', 'chofer', 'choferes-de-seguridad',
  'lancero', 'kaibil', 'pachacute',
]);

function leerCategoria(valor) {
  if (valor?.startsWith('{')) {
    const { label, emoji, destino } = JSON.parse(valor);
    return { label, emoji, destino: destino ?? null };
  }
  return { label: valor, emoji: null, destino: null };
}

function validarEmoji(valor) {
  if (valor == null || valor === '') return null;
  const emoji = typeof valor === 'string' ? valor.trim() : '';
  if (emoji === ':dron:') return emoji;
  const segmentador = new Intl.Segmenter();
  if (!emoji || emoji.length > 32 || [...segmentador.segment(emoji)].length !== 1
    || !/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(emoji)) {
    throw new ApiError(400, 'Selecciona o pega un solo emoji.', 'VALIDACION');
  }
  return emoji;
}

router.get('/categorias', asyncHandler(async (req, res) => {
  const { data, error } = await supabase.from('ajustes_sistema')
    .select('clave,valor').like('clave', PREFIJO_CATEGORIA + '%').order('valor');
  if (error) throw mapSupabaseError(error, 'No fue posible consultar las categorías.');
  return ok(res, (data ?? []).map(({ clave, valor }) => ({
    id: clave.slice(PREFIJO_CATEGORIA.length), ...leerCategoria(valor),
  })));
}));

const CATEGORIAS_BASE = new Map([
  ['escolta', 'LANCERO'],
  ['seguridad', 'KAIBIL'],
  ['chofer', 'PACHACUTE'],
]);

function idCategoria(nombre) {
  return nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function validarNombreCategoria(valor) {
  const nombre = typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ') : '';
  if (!nombre || nombre.length > 60 || !/^[\p{L}\p{M}0-9 /-]+$/u.test(nombre) || !idCategoria(nombre)) {
    throw new ApiError(400, 'Escribe un nombre de hasta 60 caracteres con letras o números.', 'VALIDACION');
  }
  return nombre;
}

async function consultarNombreCategoria(nombre, excluido) {
  const { data, error } = await supabase.from('ajustes_sistema')
    .select('clave,valor').like('clave', PREFIJO_CATEGORIA + '%');
  if (error) throw mapSupabaseError(error, 'No fue posible consultar las categorías.');
  const nombres = new Map(CATEGORIAS_BASE);
  for (const { clave, valor } of data ?? []) nombres.set(clave.slice(PREFIJO_CATEGORIA.length), leerCategoria(valor).label);
  if ([...nombres].some(([id, label]) => id !== excluido && idCategoria(label) === idCategoria(nombre))) {
    throw new ApiError(409, 'Ya existe una categoría con ese nombre.', 'CONFLICTO');
  }
  return nombres;
}

async function validarDestinoEquipo(entrada) {
  let destino = null;
  if (entrada != null) {
    if (!['persona', 'lugar'].includes(entrada.tipo)
      || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(entrada.id)) {
      throw new ApiError(400, 'Selecciona una persona o un lugar del catálogo.', 'VALIDACION');
    }
    const { data, error: errorDestino } = await supabase.from('clientes').select('id').eq('id', entrada.id).maybeSingle();
    if (errorDestino) throw mapSupabaseError(errorDestino, 'No fue posible verificar el destino.');
    if (!data) throw new ApiError(404, 'El destino ya no está en el catálogo.', 'NO_ENCONTRADO');
    destino = { id: data.id, tipo: entrada.tipo };
  }
  return destino;
}

router.post('/categorias', requireRole('admin'), asyncHandler(async (req, res) => {
  const nombre = validarNombreCategoria(req.body?.nombre);
  const id = idCategoria(nombre);
  if (CATEGORIAS_RESERVADAS.has(id)) {
    throw new ApiError(409, 'Ya existe una categoría con ese nombre.', 'CONFLICTO');
  }
  await consultarNombreCategoria(nombre);
  const emoji = validarEmoji(req.body?.emoji);
  const destino = await validarDestinoEquipo(req.body?.destino);
  const { error } = await supabase.from('ajustes_sistema').insert({
    clave: PREFIJO_CATEGORIA + id,
    valor: emoji || destino ? JSON.stringify({ label: nombre, emoji, destino }) : nombre,
    categoria: 'categorias_personal',
    tipo: 'texto',
    publico: false,
    editable: false,
    updated_by: req.user.id,
  });
  if (error?.code === '23505') throw new ApiError(409, 'Ya existe una categoría con ese nombre.', 'CONFLICTO');
  if (error) throw mapSupabaseError(error, 'No fue posible crear la categoría.');
  return res.status(201).json({ ok: true, data: { id, label: nombre, emoji, destino } });
}));

router.patch('/categorias/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const { id } = req.params;
  const nombre = validarNombreCategoria(req.body?.nombre);
  const emoji = validarEmoji(req.body?.emoji);
  if (idCategoria(nombre) === 'todos-los-equipos' || idCategoria(nombre) === 'todos') {
    throw new ApiError(409, 'Ese nombre corresponde al filtro general de equipos.', 'CONFLICTO');
  }
  const categorias = await consultarNombreCategoria(nombre, id);
  if (!categorias.has(id) || id === 'todos') {
    throw new ApiError(404, 'No se encontró la categoría.', 'NO_ENCONTRADO');
  }
  const destino = await validarDestinoEquipo(req.body?.destino);
  const { error } = await supabase.from('ajustes_sistema').upsert({
    clave: PREFIJO_CATEGORIA + id,
    valor: emoji || destino ? JSON.stringify({ label: nombre, emoji, destino }) : nombre,
    categoria: 'categorias_personal',
    tipo: 'texto',
    publico: false,
    editable: false,
    updated_by: req.user.id,
  }, { onConflict: 'clave' });
  if (error) throw mapSupabaseError(error, 'No fue posible editar la categoría.');
  return ok(res, { id, label: nombre, emoji, destino });
}));

// Endpoint seguro atómico para vaciado de papelera protegiendo historial en el backend
router.post(
  '/vaciar-papelera',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    // 1. Intentar primero mediante la función atómica en PostgreSQL si está disponible
    try {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('vaciar_papelera_escoltas', {
        p_actor_id: req.user.id,
      });
      if (!rpcErr && rpcRes && typeof rpcRes.purgados === 'number') {
        if (rpcRes.purgados > 0) {
          await audit({
            tabla: 'escoltas',
            operacion: 'DELETE_PAPELERA_BATCH',
            registro_id: req.user.id,
            cambios: rpcRes,
            usuario_id: req.user.id,
          });
        }
        return ok(res, {
          mensaje: `Papelera procesada: ${rpcRes.purgados} purgado(s), ${rpcRes.protegidos} protegido(s) por historial laboral/financiero.`,
          purgados: rpcRes.purgados,
          protegidos: rpcRes.protegidos,
        });
      }
    } catch {}

    // 2. Fallback de protección estricta en el servidor
    const { data: candidatos, error: errCandidatos } = await supabase
      .from('escoltas')
      .select('id, codigo, cedula, nombres, apellidos, notas')
      .ilike('notas', '%[PAPELERA:true]%');

    if (errCandidatos) throw mapSupabaseError(errCandidatos, 'Error consultando papelera.');

    let purgados = 0;
    let protegidos = 0;
    const idsPurgados = [];

    for (const item of candidatos || []) {
      // Verificar todas las dependencias foráneas de forma estricta (operativas y financieras)
      const checks = [
        supabase.from('asignaciones').select('id').eq('escolta_id', item.id).limit(1),
        supabase.from('nomina_detalles').select('id').eq('escolta_id', item.id).limit(1),
        supabase.from('asistencias').select('id').eq('escolta_id', item.id).limit(1),
        supabase.from('permisos').select('id').eq('escolta_id', item.id).limit(1),
        supabase.from('pagos').select('id').eq('escolta_id', item.id).limit(1),
      ];

      // Si existen módulos de RRHH o Choferes, verificar referencias
      try {
        checks.push(supabase.from('personal').select('id').eq('cedula', item.cedula).limit(1));
        checks.push(supabase.from('choferes_conductores').select('id').eq('personal_id', item.id).limit(1));
      } catch {}

      const resultados = await Promise.all(checks);
      const tieneDependencias = resultados.some(r => (r.data && r.data.length > 0) || r.error);

      if (tieneDependencias) {
        protegidos++;
        continue;
      }

      // Eliminar de forma segura
      const { error: errDel } = await supabase.from('escoltas').delete().eq('id', item.id);
      if (!errDel) {
        purgados++;
        idsPurgados.push(item.id);
      } else {
        protegidos++;
      }
    }

    if (purgados > 0) {
      await audit({
        tabla: 'escoltas',
        operacion: 'DELETE_PAPELERA_BATCH',
        registro_id: req.user.id,
        cambios: { purgados, protegidos, ids: idsPurgados },
        usuario_id: req.user.id,
      });
    }

    return ok(res, {
      mensaje: `Papelera procesada: ${purgados} purgado(s), ${protegidos} protegido(s) por historial laboral/financiero.`,
      purgados,
      protegidos,
    });
  }),
);

router.post('/:id/vacaciones', requireRole('admin', 'supervisor'), asyncHandler(async (req, res) => {
  const { id } = parsear(esquemaId, req.params);
  const { data: tipo, error: errorTipo } = await supabase.from('tipos_permiso')
    .select('id').eq('nombre', 'Vacaciones').eq('activo', true).maybeSingle();
  if (errorTipo) throw mapSupabaseError(errorTipo, 'No se pudo consultar el tipo de permiso.');
  if (!tipo) throw new ApiError(409, 'Activa el tipo de permiso Vacaciones antes de registrar el período.');

  const datos = parsear(esquemaPermisoCrear, {
    escolta_id: id, tipo_id: tipo.id, fecha_inicio: req.body?.fecha_inicio, fecha_fin: req.body?.fecha_fin,
    motivo: 'Vacaciones registradas desde Personal', estado: 'aprobado',
  });
  const { data: cruces, error: errorCruces } = await supabase.from('permisos')
    .select('id,tipo_id,fecha_inicio,fecha_fin,estado').eq('escolta_id', id).in('estado', ['aprobado', 'pendiente'])
    .lte('fecha_inicio', datos.fecha_fin).gte('fecha_fin', datos.fecha_inicio);
  if (errorCruces) throw mapSupabaseError(errorCruces, 'No se pudieron validar las vacaciones.');
  const existente = cruces.find((fila) => fila.tipo_id === tipo.id && fila.estado === 'aprobado'
    && fila.fecha_inicio === datos.fecha_inicio && fila.fecha_fin === datos.fecha_fin);
  if (existente) return ok(res, existente);
  if (cruces.length) throw new ApiError(409, 'El rango coincide con otro permiso del integrante.');

  const { data, error } = await supabase.from('permisos').insert({
    ...datos, solicitado_por: req.user.id, aprobado_por: req.user.id, aprobado_at: new Date().toISOString(),
  }).select('id,fecha_inicio,fecha_fin,estado').single();
  if (error) throw mapSupabaseError(error, 'No se pudieron registrar las vacaciones.');
  await audit({ tabla: 'permisos', operacion: 'crear', registro_id: data.id, cambios: { nuevo: datos }, usuario_id: req.user.id });
  return creado(res, data);
}));

const CLAVE_HISTORIAL_ROTACIONES = 'personal.rotaciones.v1';

async function leerHistorialRotaciones() {
  const { data, error } = await supabase
    .from('ajustes_sistema')
    .select('valor')
    .eq('clave', CLAVE_HISTORIAL_ROTACIONES)
    .maybeSingle();
  if (error) throw mapSupabaseError(error, 'No fue posible consultar el historial de rotaciones.');
  if (!data?.valor) return [];
  try {
    const parsed = JSON.parse(data.valor);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

router.get('/rotaciones', requireRole('admin', 'supervisor', 'contador'), asyncHandler(async (_req, res) => {
  const historial = await leerHistorialRotaciones();
  return ok(res, historial);
}));

router.post('/rotaciones', requireRole('admin', 'supervisor'), asyncHandler(async (req, res) => {
  const body = req.body || {};
  const motivo = typeof body.motivo === 'string' ? body.motivo.trim() : '';
  if (motivo.length < 2) {
    throw new ApiError(400, 'Indica el motivo del cambio o rotación de personal.', 'VALIDACION');
  }
  const escoltaNombre = typeof body.escolta_nombre === 'string' ? body.escolta_nombre.trim() : '';
  if (!escoltaNombre) {
    throw new ApiError(400, 'El nombre del integrante es obligatorio.', 'VALIDACION');
  }

  const hoyCaracas = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' }).format(new Date());
  const registro = {
    id: crypto.randomUUID(),
    escolta_id: body.escolta_id || null,
    escolta_nombre: escoltaNombre,
    codigo: typeof body.codigo === 'string' ? body.codigo.trim() : '',
    cedula: typeof body.cedula === 'string' ? body.cedula.trim() : '',
    tipo: body.tipo === 'rotacion_turno' ? 'rotacion_turno' : 'cambio_grupo',
    grupo_origen: typeof body.grupo_origen === 'string' ? body.grupo_origen.trim() : '—',
    grupo_destino: typeof body.grupo_destino === 'string' ? body.grupo_destino.trim() : '—',
    motivo,
    detalle: typeof body.detalle === 'string' ? body.detalle.trim() : '',
    fecha_efectiva: /^\d{4}-\d{2}-\d{2}$/.test(String(body.fecha_efectiva || '')) ? body.fecha_efectiva : hoyCaracas,
    fecha_registro: new Date().toISOString(),
    usuario_id: req.user?.id || null,
    usuario_nombre: req.appUser?.full_name || req.user?.email || 'Sistema',
  };

  const historial = await leerHistorialRotaciones();
  const actualizado = [registro, ...historial].slice(0, 1000);
  const { error } = await supabase
    .from('ajustes_sistema')
    .upsert({ clave: CLAVE_HISTORIAL_ROTACIONES, valor: JSON.stringify(actualizado) }, { onConflict: 'clave' });
  if (error) throw mapSupabaseError(error, 'No fue posible guardar el historial de rotación.');

  await audit({
    tabla: 'escoltas',
    operacion: registro.tipo === 'rotacion_turno' ? 'ROTACION_TURNO' : 'CAMBIO_GRUPO',
    registro_id: registro.escolta_id || req.user.id,
    cambios: { nuevo: registro },
    usuario_id: req.user.id,
  });

  return creado(res, registro);
}));

// Montar router CRUD
router.use('/', routerCrud);

export default router;

import { Router } from 'express';
import { descargarRespaldo } from '../lib/respaldo.js';
import { supabase } from '../lib/supabase.js';
import { audit } from '../lib/audit.js';
import { ApiError, mapSupabaseError } from '../lib/errors.js';
import { asyncHandler, ok, rangoReporte } from '../lib/http.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { esquemaAjustesActualizar } from '../schemas.js';
import {
  ADMIN_STORAGE_PREFIX,
  CLASIFICACIONES_BASE_FABRICA,
  PERSONAL_BASE_FABRICA,
} from '../lib/personalBaseFabrica.js';

const router = Router();
router.post('/respaldo', requireRole('admin'), asyncHandler(descargarRespaldo));

// Definición de tablas operativas por módulo (orden seguro de llaves foráneas).
// NUNCA borra los 23 escoltas base, grados, profiles, custom_roles, turnos ni tipos_permiso.
const MODULOS_RESET = {
  descansos: {
    nombre: 'Descansos y Permisos',
    tablas: ['permisos', 'asistencias', 'asignaciones', 'clientes'],
    limpiarRotacion: true,
  },
  nomina: {
    nombre: 'Nómina, Pagos y Recibos',
    tablas: ['pagos', 'nomina_detalles', 'periodos_nomina'],
  },
  rrhh: {
    nombre: 'Recursos Humanos',
    tablas: ['anticipos_prestamos', 'rrhh_eventos', 'personal'],
  },
  choferes: {
    nombre: 'Choferes y Flota',
    tablas: ['choferes_pagos', 'choferes_viaticos', 'choferes_guias', 'choferes_viajes', 'choferes_conductores'],
  },
  auditoria: {
    nombre: 'Auditoría',
    tablas: ['auditoria'],
  },
};

async function vaciarTablaSegura(tabla) {
  if (tabla === 'permisos') {
    const { data, error } = await supabase.rpc('restablecer_permisos_y_folios');
    if (error) throw mapSupabaseError(error, 'No fue posible restablecer los permisos y su numeración.');
    return Number(data);
  }
  const { data, error } = await supabase
    .from(tabla)
    .delete()
    .not('id', 'is', null)
    .select('id');

  if (error) {
    if (error.code === '42P01' || /does not exist|schema cache/i.test(error.message || '')) {
      return 0;
    }
    throw mapSupabaseError(error, `No fue posible vaciar la tabla ${tabla}.`);
  }
  return Array.isArray(data) ? data.length : 0;
}

async function restablecerPersonalBase(actorId) {
  // 1. Asegurar clasificaciones base LANCERO, KAIBIL, PACHACUTE
  for (const c of CLASIFICACIONES_BASE_FABRICA) {
    const { error } = await supabase.from('ajustes_sistema').upsert({
      clave: c.clave,
      valor: c.valor,
      categoria: 'categorias_personal',
      tipo: 'texto',
      publico: false,
      editable: false,
      updated_by: actorId,
    }, { onConflict: 'clave' });
    if (error) throw mapSupabaseError(error, `No fue posible restaurar la clasificación ${c.valor}.`);
  }

  // 2. Obtener mapa de grados oficiales
  const { data: gradosRows } = await supabase.from('grados').select('id, nombre');
  const gradoPorNombre = Object.fromEntries((gradosRows || []).map((g) => [g.nombre, g.id]));

  // 3. Restaurar intactos los 23 integrantes base (nunca se borran)
  const cedulasBase = new Set(PERSONAL_BASE_FABRICA.map((p) => p.cedula));
  let restaurados = 0;

  for (const p of PERSONAL_BASE_FABRICA) {
    const fotoRef = `${ADMIN_STORAGE_PREFIX}/personal-${p.cedula}-foto.jpg`;
    const fotoCiRef = `${ADMIN_STORAGE_PREFIX}/personal-${p.cedula}-ci.jpg`;
    const notas = `[CAT:${p.cat}] [CARGO:${p.grado} · ${p.unidad}] [AREA:Operaciones] [TURNO:Diurno (08:00 - 20:00)] [FOTO_CI:${fotoCiRef}]`;
    const payload = {
      codigo: p.codigo,
      nombres: p.nombres,
      apellidos: p.apellidos,
      cedula: p.cedula,
      direccion: p.direccion,
      grado_id: gradoPorNombre[p.grado] || null,
      estado: 'activo',
      foto_url: fotoRef,
      notas,
    };

    const { data: existente } = await supabase.from('escoltas').select('id').eq('cedula', p.cedula).maybeSingle();
    if (existente) {
      const { error } = await supabase.from('escoltas').update(payload).eq('id', existente.id);
      if (error) throw mapSupabaseError(error, `No fue posible restaurar a ${p.apellidos} ${p.nombres}.`);
    } else {
      const { error } = await supabase.from('escoltas').insert(payload);
      if (error) throw mapSupabaseError(error, `No fue posible reincorporar a ${p.apellidos} ${p.nombres}.`);
    }
    restaurados++;
  }

  // 4. Eliminar únicamente registros de prueba adicionales fuera de los 23 escoltas base
  const { data: todosEscoltas } = await supabase.from('escoltas').select('id, cedula');
  let extrasEliminados = 0;
  for (const row of todosEscoltas || []) {
    if (cedulasBase.has(String(row.cedula || '').trim())) continue;
    const { error } = await supabase.from('escoltas').delete().eq('id', row.id);
    if (!error) extrasEliminados++;
  }

  const [categorias, fichas] = await Promise.all([
    supabase.from('ajustes_sistema').select('clave').like('clave', 'personal.categoria.%'),
    supabase.from('escoltas').select('notas').like('notas', '%[CAT:%'),
  ]);
  if (categorias.error || fichas.error) {
    throw mapSupabaseError(categorias.error || fichas.error, 'No fue posible comprobar los grupos de prueba.');
  }
  const enUso = new Set(fichas.data.map(({ notas }) => notas?.match(/\[CAT:([^\]]+)\]/)?.[1]));
  const prefijo = 'personal.categoria.';
  const clavesPrueba = categorias.data.map(({ clave }) => clave).filter((clave) => {
    const id = clave.slice(prefijo.length);
    return /^(prueba|pruebas|test)(-|$)/.test(id) && !enUso.has(id);
  });
  let gruposEliminados = 0;
  if (clavesPrueba.length) {
    const { data, error } = await supabase.from('ajustes_sistema').delete().in('clave', clavesPrueba).select('clave');
    if (error) throw mapSupabaseError(error, 'No fue posible retirar los grupos de prueba.');
    gruposEliminados = data.length;
  }

  return {
    escoltas_base_restaurados: restaurados,
    registros_prueba_eliminados: extrasEliminados,
    grupos_prueba_eliminados: gruposEliminados,
  };
}

/** Lectura: cualquier usuario autenticado ve los ajustes públicos. */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const rango = rangoReporte(req.query);
    let consulta = supabase
      .from('ajustes_sistema')
      .select(rango ? 'id,clave,categoria,tipo,publico,editable,updated_at' : 'id,clave,valor,descripcion,categoria,tipo,publico,editable,updated_at')
      .order('categoria', { ascending: true })
      .order('clave', { ascending: true });

    if (rango || req.user.role !== 'admin') consulta = consulta.eq('publico', true);
    if (rango) consulta = consulta.order('id').range(...rango);

    const { data, error } = await consulta;
    if (error) throw mapSupabaseError(error, 'No fue posible consultar los ajustes.');
    return ok(res, data ?? []);
  }),
);

/** Escritura: solo administrador y solo ajustes marcados como editables. */
router.patch(
  '/',
  requireRole('admin'),
  (req, res, next) => {
    if (req.body?.cambios && !Array.isArray(req.body.cambios) && typeof req.body.cambios === 'object') {
      req.body.cambios = Object.entries(req.body.cambios).map(([clave, valor]) => ({
        clave,
        valor: valor != null ? String(valor) : '',
      }));
    }
    next();
  },
  validate(esquemaAjustesActualizar),
  asyncHandler(async (req, res) => {
    const cambios = req.body.cambios;
    const claves = cambios.map((item) => item.clave);

    const { data: existentes, error: consultaError } = await supabase
      .from('ajustes_sistema')
      .select('id,clave,editable')
      .in('clave', claves);
    if (consultaError) throw mapSupabaseError(consultaError, 'No fue posible validar los ajustes.');

    const porClave = new Map((existentes ?? []).map((item) => [item.clave, item]));
    const noEditables = cambios.filter((item) => {
      const actual = porClave.get(item.clave);
      return !actual || actual.editable === false;
    });
    if (noEditables.length > 0) {
      throw mapSupabaseError(
        { code: '42501', message: 'Uno o más ajustes no existen o no se pueden modificar.' },
        'No fue posible guardar los ajustes.',
      );
    }

    for (const item of cambios) {
      const { error } = await supabase
        .from('ajustes_sistema')
        .update({ valor: item.valor ?? '', updated_by: req.user.id })
        .eq('clave', item.clave);
      if (error) throw mapSupabaseError(error, `No fue posible guardar el ajuste ${item.clave}.`);
    }

    await audit({
      tabla: 'ajustes_sistema',
      operacion: 'UPDATE',
      registro_id: porClave.get(cambios[0].clave).id,
      cambios: Object.fromEntries(cambios.map((item) => [item.clave, item.valor ?? ''])),
      usuario_id: req.user.id,
    });

    return ok(res, { guardados: claves.length });
  }),
);

/**
 * Restablecimiento de valores de fábrica por módulo o total (exclusivo administradores).
 * - Para módulos operativos: borra los registros de prueba del módulo seleccionado.
 * - Para 'personal': restaura los 23 escoltas base a su estado original (LANCERO/KAIBIL/PACHACUTE,
 *   fotos, cédulas y grados) sin borrar nunca la data oficial, y limpia solo registros extra de prueba.
 */
router.post(
  '/restablecer-fabrica',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const modulo = String(req.body?.modulo || 'todos').trim().toLowerCase();
    const confirmacion = String(req.body?.confirmacion || '').trim().toUpperCase();

    if (modulo === 'todos' && confirmacion !== 'RESTABLECER') {
      throw new ApiError(400, 'Escribe RESTABLECER para confirmar el restablecimiento total.', 'CONFIRMACION_REQUERIDA');
    }

    if (modulo !== 'todos' && modulo !== 'personal' && !MODULOS_RESET[modulo]) {
      throw new ApiError(400, `Módulo no reconocido para restablecer: ${modulo}`, 'MODULO_INVALIDO');
    }

    const resumen = {};
    let totalEliminados = 0;

    const modulosAEjecutar = modulo === 'todos'
      ? ['nomina', 'descansos', 'rrhh', 'choferes', 'auditoria']
      : (modulo === 'personal' ? [] : [modulo]);

    for (const key of modulosAEjecutar) {
      const cfg = MODULOS_RESET[key];
      for (const tabla of cfg.tablas) {
        const cant = await vaciarTablaSegura(tabla);
        resumen[tabla] = cant;
        totalEliminados += cant;
      }
      if (cfg.limpiarRotacion) {
        const { data: rotDel, error: rotErr } = await supabase
          .from('ajustes_sistema')
          .delete()
          .eq('clave', 'rotacion_operativa_v1')
          .select('id');
        if (rotErr) throw mapSupabaseError(rotErr, 'No fue posible restablecer la matriz de rotación.');
        const rotCant = Array.isArray(rotDel) ? rotDel.length : 0;
        resumen.rotacion_operativa = rotCant;
        totalEliminados += rotCant;
      }
    }

    if (modulo === 'personal' || modulo === 'todos') {
      const infoPersonal = await restablecerPersonalBase(req.user.id);
      Object.assign(resumen, infoPersonal);
      totalEliminados += infoPersonal.registros_prueba_eliminados + infoPersonal.grupos_prueba_eliminados;
    }

    await audit({
      tabla: modulo === 'todos' ? 'sistema' : modulo,
      operacion: 'FACTORY_RESET',
      registro_id: req.user.id,
      cambios: {
        modulo,
        protegido: ['escoltas_base_23', 'grados', 'profiles', 'custom_roles', 'turnos', 'tipos_permiso'],
        resumen,
        total_eliminados: totalEliminados,
      },
      usuario_id: req.user.id,
    });

    const etiqueta = modulo === 'todos'
      ? 'Todos los módulos'
      : modulo === 'personal'
        ? 'Personal y Escoltas'
        : MODULOS_RESET[modulo].nombre;

    return ok(res, {
      modulo,
      mensaje: modulo === 'personal'
        ? `Personal restablecido. Se restauraron los 23 escoltas base y se retiraron ${resumen.grupos_prueba_eliminados} grupos de prueba vacíos.`
        : `${etiqueta} restablecido a valores de fábrica.`,
      totalEliminados,
      resumen,
    });
  }),
);

export default router;

import { Router } from 'express';
import { supabase } from '../lib/supabase.js';
import { audit } from '../lib/audit.js';
import { ApiError, mapSupabaseError } from '../lib/errors.js';
import { asyncHandler, ok } from '../lib/http.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { esquemaAjustesActualizar } from '../schemas.js';

const router = Router();

// Tablas operativas que se limpian en el restablecimiento de fábrica (en orden seguro de llaves foráneas).
// NUNCA incluye escoltas, grados, profiles, custom_roles, turnos, tipos_permiso ni categorías de personal.
const TABLAS_OPERATIVAS_RESET = [
  'pagos',
  'nomina_detalles',
  'periodos_nomina',
  'permisos',
  'asistencias',
  'asignaciones',
  'clientes',
  'anticipos_prestamos',
  'rrhh_eventos',
  'personal',
  'choferes_pagos',
  'choferes_viaticos',
  'choferes_guias',
  'choferes_viajes',
  'choferes_conductores',
  'auditoria',
];

/** Lectura: cualquier usuario autenticado ve los ajustes públicos. */
router.get(
  '/',
  asyncHandler(async (req, res) => {
    let consulta = supabase
      .from('ajustes_sistema')
      .select('id,clave,valor,descripcion,categoria,tipo,publico,editable,updated_at')
      .order('categoria', { ascending: true })
      .order('clave', { ascending: true });

    if (req.user.role !== 'admin') consulta = consulta.eq('publico', true);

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
 * Restablecimiento de valores de fábrica (exclusivo administradores).
 * Borra registros operativos y de prueba en todos los módulos EXCEPTO Personal/Escoltas,
 * grados, equipos/clasificaciones, usuarios, roles y catálogos base.
 */
router.post(
  '/restablecer-fabrica',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const confirmacion = String(req.body?.confirmacion || '').trim().toUpperCase();
    if (confirmacion !== 'RESTABLECER') {
      throw new ApiError(400, 'Escribe RESTABLECER para confirmar la operación.', 'CONFIRMACION_REQUERIDA');
    }

    const resumen = {};
    let totalEliminados = 0;

    for (const tabla of TABLAS_OPERATIVAS_RESET) {
      const { data, error } = await supabase
        .from(tabla)
        .delete()
        .not('id', 'is', null)
        .select('id');

      if (error) {
        // Ignorar tablas opcionales que no existan en esta instalación
        if (error.code === '42P01' || /does not exist|schema cache/i.test(error.message || '')) {
          continue;
        }
        throw mapSupabaseError(error, `No fue posible vaciar el módulo (${tabla}).`);
      }

      const cantidad = Array.isArray(data) ? data.length : 0;
      resumen[tabla] = cantidad;
      totalEliminados += cantidad;
    }

    // Restablecer únicamente la matriz de rotación operativa guardada (conservando categorías de personal y ajustes de empresa)
    const { data: rotDel, error: rotErr } = await supabase
      .from('ajustes_sistema')
      .delete()
      .eq('clave', 'rotacion_operativa_v1')
      .select('id');
    if (rotErr) throw mapSupabaseError(rotErr, 'No fue posible restablecer la matriz de rotación.');
    const rotCantidad = Array.isArray(rotDel) ? rotDel.length : 0;
    resumen.rotacion_operativa = rotCantidad;
    totalEliminados += rotCantidad;

    await audit({
      tabla: 'sistema',
      operacion: 'FACTORY_RESET',
      registro_id: req.user.id,
      cambios: {
        protegido: ['escoltas', 'grados', 'categorias_personal', 'profiles', 'custom_roles', 'turnos', 'tipos_permiso'],
        resumen,
        total_eliminados: totalEliminados,
      },
      usuario_id: req.user.id,
    });

    return ok(res, {
      mensaje: 'Sistema restablecido a valores de fábrica. Los datos de Personal y Escoltas se conservaron intactos.',
      totalEliminados,
      resumen,
    });
  }),
);

export default router;

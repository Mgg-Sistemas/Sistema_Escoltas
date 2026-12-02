import { supabase } from '../lib/supabase.js';
import { decodificarMetaPago } from '../lib/pagoMeta.js';
import { apiFetch } from '../lib/api.js';
import { categoriaEquipo, nombreCompleto, TABLAS, totalNomina } from '../lib/data.js';
import { catalogoEquipos } from '../lib/equipos.js';
import { estadoLabel, ROLES_LABELS } from '../lib/constants.js';
import { definirAmbito } from './catalogoReportes.ts';
import { hoyReporte } from './reporteModuloMoldeable.ts';
import { resumirDescansos } from './resumenDescansos.js';

const cantidad = (v) => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
const nombre = (fila) => fila ? nombreCompleto(fila) : null;
const etiqueta = (fila) => fila?.estado ? estadoLabel(fila.estado) : null;
const activo = (v) => v === true ? 'Activo' : v === false ? 'Inactivo' : null;

async function paginas(solicitar, senal, tamano = 500) {
  const filas = [];
  for (let offset = 0; ; offset += tamano) {
    senal.throwIfAborted();
    const pagina = await solicitar(offset, tamano);
    senal.throwIfAborted();
    filas.push(...pagina);
    if (pagina.length < tamano) return filas;
  }
}

function leer(tabla, select, senal, filtro = (query) => query) {
  return paginas(async (offset, tamano) => {
    const { data, error } = await filtro(supabase.from(tabla).select(select))
      .order('id').range(offset, offset + tamano - 1).abortSignal(senal);
    if (error) throw new Error('No se pudo consultar ' + tabla + ': ' + error.message);
    return data ?? [];
  }, senal);
}

const leerAPI = (ruta, senal) => paginas(
  (offset, limit) => apiFetch(`${ruta}?reporte=1&offset=${offset}&limit=${limit}`, { senal }),
  senal, 200,
);

export async function reportePersonal(senal) {
  const hoy = hoyReporte();
  const [fichas, categorias, permisos, rotaciones, asignaciones] = await Promise.all([
    leer(TABLAS.escoltas, 'id,codigo,nombres,apellidos,cedula,direccion,estado,fecha_ingreso,notas,grados(nombre)', senal),
    apiFetch('/escoltas/categorias', { senal }),
    leer(TABLAS.permisos, 'id,escolta_id,tipos_permiso!inner(nombre)', senal, (q) => q
      .eq('estado', 'aprobado').ilike('tipos_permiso.nombre', 'vacaciones')
      .lte('fecha_inicio', hoy).gte('fecha_fin', hoy)),
    apiFetch('/escoltas/rotaciones', { senal }).catch(() => []),
    leer(TABLAS.asignaciones, 'id,escolta_id,clientes(nombre)', senal, (q) => q
      .in('estado', ['activa', 'activo']).lte('fecha_inicio', hoy)
      .or(`fecha_fin.is.null,fecha_fin.gte.${hoy}`)),
  ]);
  const deVacaciones = new Set(permisos.map((p) => p.escolta_id));
  const equipos = new Map([['escolta', 'LANCERO'], ['seguridad', 'KAIBIL'], ['chofer', 'PACHACUTE']]);
  categorias.forEach(({ id, label }) => equipos.set(id, label));
  const integrantes = fichas.filter((r) => !r.notas?.includes('[PAPELERA:true]'));
  const equipo = (r) => equipos.get(categoriaEquipo(r)) ?? categoriaEquipo(r);
  const ubicaciones = new Map();
  for (const asignacion of asignaciones) {
    const destino = asignacion.clientes?.nombre;
    if (!destino) continue;
    const destinos = ubicaciones.get(asignacion.escolta_id) ?? new Set();
    destinos.add(destino);
    ubicaciones.set(asignacion.escolta_id, destinos);
  }
  const listaRotaciones = Array.isArray(rotaciones) ? rotaciones : [];
  return [definirAmbito('personal', 'Personal operativo',
    ['Código', 'Grado', 'Nombre', 'Clasificación', 'Ubicación operativa', 'Cédula', 'Dirección', 'Estado', 'Ingreso'],
    integrantes.map((r) => [
      r.codigo, r.grados?.nombre, nombre(r), equipo(r), [...(ubicaciones.get(r.id) ?? [])].sort().join(', ') || null,
      r.cedula, r.direccion, r.estado === 'activo' && deVacaciones.has(r.id) ? estadoLabel('vacaciones') : etiqueta(r), r.fecha_ingreso,
    ])),
  definirAmbito('carnets', 'Vigencia de carnets', ['Nombre', 'Código', 'Clasificación', 'Vencimiento', 'Estado'],
    integrantes.map((r) => {
      const fecha = r.notas?.match(/\[VIGENCIA:(\d{4}-\d{2}-\d{2})\]/)?.[1];
      return [nombre(r), r.codigo, equipo(r), fecha, fecha ? fecha < hoy ? 'Vencido' : 'Vigente' : 'Sin vigencia registrada'];
    })),
  definirAmbito('rotaciones-personal', 'Cambios y rotaciones de personal',
    ['Fecha', 'Personal', 'Código', 'Tipo', 'Origen', 'Destino', 'Motivo', 'Detalle', 'Responsable'],
    listaRotaciones.map((r) => [
      String(r.fecha_efectiva || r.fecha_registro || '').slice(0, 10),
      r.escolta_nombre,
      r.codigo || '—',
      r.tipo === 'rotacion_turno' ? 'Rotación de turno' : 'Cambio de grupo',
      r.grupo_origen || '—',
      r.grupo_destino || '—',
      r.motivo,
      r.detalle || '—',
      r.usuario_nombre || 'Sistema',
    ]))];
}

export const PERMISO_RELACIONES = 'solicitante:profiles!permisos_solicitado_por_fkey(full_name),revisor:profiles!permisos_aprobado_por_fkey(full_name)';

export function diasPermiso(permiso) {
  const inicio = Date.parse(permiso.fecha_inicio);
  const fin = Date.parse(permiso.fecha_fin || permiso.fecha_inicio);
  return Number.isFinite(inicio) && fin >= inicio ? (fin - inicio) / 86_400_000 + 1 : null;
}

const horaPermiso = new Intl.DateTimeFormat('es-VE', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Caracas',
});
const fechaHoraPermiso = (valor) => valor && Number.isFinite(Date.parse(valor)) ? horaPermiso.format(new Date(valor)) : null;

export function folioPermiso(folio) {
  return folio == null ? null : 'PER-' + String(folio).padStart(5, '0');
}

export function ambitoPermisos(filas, titulo = 'Solicitudes de permiso', grupos = catalogoEquipos([])) {
  const hoy = hoyReporte();
  const grupoDe = etiquetaGrupoOperativo(grupos);
  return definirAmbito('descansos-y-permisos', titulo, [
    'Personal', 'Código', 'Cargo', 'Grupo', 'Tipo', 'Estado', 'Vigencia', 'Inicio', 'Fin', 'Días calendario',
    'Registrado', 'Revisado', 'Aprobado por', 'Última actualización', 'Motivo', 'Notas de revisión', 'Folio',
  ], filas.map((r) => [
    nombre(r.escoltas), r.escoltas?.codigo,
    r.escoltas?.cargo || r.escoltas?.notas?.match(/\[CARGO:([^\]]+)\]/)?.[1]?.trim() || grupoDe(r.escoltas),
    grupoDe(r.escoltas), r.tipos_permiso?.nombre || r.tipos_permiso?.descripcion,
    etiqueta(r), r.estado === 'aprobado' ? hoy < r.fecha_inicio ? 'Programado'
      : hoy > (r.fecha_fin || r.fecha_inicio) ? 'Finalizado' : 'Vigente' : null,
    r.fecha_inicio, r.fecha_fin || r.fecha_inicio, diasPermiso(r),
    fechaHoraPermiso(r.created_at), fechaHoraPermiso(r.aprobado_at),
    r.estado === 'aprobado' ? r.revisor?.full_name : null, fechaHoraPermiso(r.updated_at),
    r.motivo, r.notas_revision, folioPermiso(r.folio),
  ]));
}

function etiquetaGrupoOperativo(grupos) {
  const etiquetas = new Map(grupos.map(({ id, label }) => [id, label]));
  return (persona) => {
    if (!persona) return null;
    const id = categoriaEquipo(persona);
    return etiquetas.get(id) || id.toUpperCase();
  };
}

export function reporteOperacion(verPermisos, verTurnos, {
  grupoId = 'todos', grupos = catalogoEquipos([]), mes, rotacion, soloUsuario,
} = {}) {
  const grupoDe = etiquetaGrupoOperativo(grupos);
  const filtrarGrupo = (filas) => grupoId === 'todos' ? filas
    : filas.filter(({ escoltas }) => escoltas && categoriaEquipo(escoltas) === grupoId);
  const grupo = grupos.find(({ id }) => id === grupoId)?.label;
  const titulo = (base) => grupoId === 'todos' ? base : `${base} · ${grupo || grupoId}`;
  return async (senal) => {
    const resultado = [];
    if (verPermisos) {
      const [filas, personal] = await Promise.all([
        leer(TABLAS.permisos,
          `id,escolta_id,tipo_id,folio,fecha_inicio,fecha_fin,estado,motivo,notas_revision,created_at,updated_at,aprobado_at,escoltas(nombres,apellidos,codigo,notas),tipos_permiso(nombre,descripcion),${PERMISO_RELACIONES}`, senal),
        leer(TABLAS.escoltas, 'id,nombres,apellidos,codigo,notas,estado', senal,
          (q) => soloUsuario ? q.eq('user_id', soloUsuario) : q),
      ]);
      const { tituloMes, filas: descansos } = resumirDescansos({
        escoltas: personal.filter((r) => !r.notas?.includes('[PAPELERA:true]')),
        permisos: filas,
        tiposPermiso: Object.fromEntries(filas.map((r) => [r.tipo_id, r.tipos_permiso])),
        mes, rotacion, grupoId, categorias: grupos,
      });
      resultado.push(definirAmbito('resumen-descansos', titulo(`Descansos · ${tituloMes}`),
        ['Personal', 'Grupo', 'Descansos', 'Días de descanso', 'Días por rotación', 'Días por descanso aprobado'],
        descansos,
        'Cada descanso es un bloque de días consecutivos dentro del mes del calendario. Agrupa por Grupo o filtra por Personal para consultar a un empleado.'));
      resultado.push(ambitoPermisos(filtrarGrupo(filas), titulo('Solicitudes de permiso'), grupos));
    }
    if (verTurnos) {
      const filas = await leer(TABLAS.asignaciones, 'id,fecha_inicio,fecha_fin,estado,escoltas(nombres,apellidos,codigo,notas),clientes(nombre),turnos(nombre)', senal);
      resultado.push(definirAmbito('turnos-distribucion', titulo('Asignaciones y turnos'),
        ['Personal', 'Grupo', 'Destino', 'Turno', 'Inicio', 'Fin', 'Estado'],
        filtrarGrupo(filas).map((r) => [nombre(r.escoltas), grupoDe(r.escoltas), r.clientes?.nombre, r.turnos?.nombre, r.fecha_inicio, r.fecha_fin, etiqueta(r)])));
      const asistencia = await leer(TABLAS.asistencias, 'id,fecha,estado,horas,check_in,check_out,escoltas(nombres,apellidos,codigo,notas)', senal);
      resultado.push(definirAmbito('asistencias', titulo('Asistencias'), ['Personal', 'Grupo', 'Fecha', 'Estado', 'Horas', 'Entrada', 'Salida'],
        filtrarGrupo(asistencia).map((r) => [nombre(r.escoltas), grupoDe(r.escoltas), r.fecha, etiqueta(r), cantidad(r.horas), r.check_in, r.check_out])));
    }
    return resultado;
  };
}

export function reporteNomina(recibos) {
  return async (senal) => {
    const [detalles, pagos] = await Promise.all([
      leer(TABLAS.detallesNomina, 'id,escolta_id,periodo_id,estado,sueldo_base,bonos,horas_extras,descuentos,pagado_at,escoltas(nombres,apellidos),periodos_nomina(nombre,fecha_inicio)', senal),
      leer(TABLAS.pagos, 'id,fecha_pago,metodo,estado,monto,comprobante_url,escoltas(nombres,apellidos),periodos_nomina(nombre)', senal),
    ]);
    const porPeriodo = (r) => r.periodos_nomina?.nombre;
    const nomina = definirAmbito('nomina', 'Nómina',
      ['Personal', 'Período', 'Inicio del período', 'Estado', 'Neto USD', 'Sueldo base USD', 'Bonos USD', 'Horas extras USD', 'Deducciones USD'],
      detalles.map((r) => [nombre(r.escoltas), porPeriodo(r), r.periodos_nomina?.fecha_inicio, etiqueta(r),
        totalNomina(r), cantidad(r.sueldo_base), cantidad(r.bonos), cantidad(r.horas_extras), cantidad(r.descuentos)]));
    const comprobantes = definirAmbito('recibos-comprobantes', 'Recibos de nómina',
      ['Personal', 'Período', 'Fecha de pago', 'Estado', 'Neto USD'],
      detalles.filter((r) => r.estado === 'pagado').map((r) => [nombre(r.escoltas), porPeriodo(r), r.pagado_at, etiqueta(r), totalNomina(r)]));
    const desembolsos = definirAmbito('pagos', 'Pagos registrados',
      ['Personal', 'Período', 'Fecha de pago', 'Método', 'Estado', 'Moneda', 'Monto', 'Equivalente USD'],
      pagos.map((r) => {
        const meta = decodificarMetaPago(r);
        const esBs = meta.moneda === 'BS' && meta.montoBs != null;
        return [
          nombre(r.escoltas),
          porPeriodo(r),
          r.fecha_pago,
          meta.tipoLabel || r.metodo,
          etiqueta(r),
          esBs ? 'Bs.' : 'USD',
          esBs ? cantidad(meta.montoBs) : cantidad(meta.montoUsd),
          cantidad(meta.montoUsd),
        ];
      }));
    return recibos ? [comprobantes, desembolsos, nomina] : [nomina, comprobantes, desembolsos];
  };
}

export function reporteRrhh(soloPersonal) {
  return async (senal) => {
    const fichas = await leerAPI('/rrhh/personal', senal);
    const personal = definirAmbito('fichas-administrativas', 'Fichas administrativas',
      ['Ficha', 'Nombre', 'Cargo', 'Empresa', 'Estado', 'Ingreso'],
      fichas.map((r) => [r.ficha_nro, [r.nombre, r.apellido].filter(Boolean).join(' '), r.cargo, r.empresa, activo(r.activo), r.fecha_ingreso]));
    if (soloPersonal) return [personal];
    const anticipos = await leerAPI('/rrhh/anticipos', senal);
    const personas = new Map(fichas.map((r) => [r.id, r]));
    const prestamos = definirAmbito('anticipos-prestamos', 'Préstamos y anticipos',
      ['Personal', 'Tipo', 'Moneda', 'Otorgado', 'Cuotas', 'Saldo', 'Estado', 'Fecha'],
      anticipos.map((r) => {
        const p = r.personal ?? personas.get(r.personal_id);
        return [[p?.nombre, p?.apellido].filter(Boolean).join(' '), r.tipo, r.moneda, cantidad(r.monto_total),
          cantidad(r.cuotas), cantidad(r.saldo_pendiente), etiqueta(r), r.created_at];
      }));
    return [prestamos, personal];
  };
}

export async function reporteUsuarios(senal) {
  const [usuarios, roles, autorizados] = await Promise.all([
    leerAPI('/usuarios', senal), apiFetch('/roles', { senal }), leerAPI('/roles/autorizados', senal),
  ]);
  const nombreRol = (r) => ROLES_LABELS[r] ?? r;
  return [
    definirAmbito('usuarios', 'Usuarios', ['Usuario', 'Nombre', 'Rol', 'Estado', 'Alta'],
      usuarios.map((r) => [r.usuario, r.full_name, nombreRol(r.role), activo(r.active), r.created_at])),
    definirAmbito('roles', 'Permisos por rol', ['Rol', 'Módulo', 'Lectura', 'Escritura', 'Acceso total'],
      (roles?.matriz ?? []).flatMap((r) => Object.entries(r.permisos ?? {}).map(([modulo, p]) =>
        [nombreRol(r.role), modulo, p.lectura ? 'Sí' : 'No', p.escritura ? 'Sí' : 'No', p.full ? 'Sí' : 'No']))),
    definirAmbito('autorizaciones', 'Usuarios autorizados', ['Usuario', 'Módulo', 'Acción', 'Estado', 'Fecha'],
      (autorizados ?? []).map((r) => [r.usuario?.usuario ?? r.usuario_id, r.modulo, r.accion, activo(r.activo), r.created_at])),
  ];
}

const fuenteTasaLabel = (f) => {
  switch (String(f || '').toLowerCase()) {
    case 'manual': return 'Manual (Gobierna API)';
    case 'bcv': return 'BCV (API)';
    case 'binance_p2p':
    case 'binance': return 'Binance P2P (API)';
    default: return f || 'API';
  }
};

export async function reporteTasas(senal) {
  const tasas = await apiFetch('/tasas/historial', { senal });
  return [definirAmbito('tasas', 'Historial de tasas bancarias', ['Moneda', 'Fecha', 'Fuente', 'Estado', 'Tasa', 'Motivo'],
    tasas.map((r) => [
      r.moneda,
      r.fecha,
      fuenteTasaLabel(r.fuente),
      r.esBancario ? (r.esFeriado ? 'Feriado bancario' : 'Fin de semana (no hábil)') : 'Día hábil',
      cantidad(r.tasa),
      r.motivoBancario,
    ]),
    'El servicio aplica una política de retención al historial de tasas (máx. 1.500 registros).')];
}

const nombrePersonaChofer = (p) => p ? [p.nombre, p.apellido].filter(Boolean).join(' ') || null : null;
const vehiculoLabel = (v) => v ? [v.placa, v.alias || [v.marca, v.modelo].filter(Boolean).join(' ')].filter(Boolean).join(' · ') : null;

export async function reporteChoferes(senal) {
  const [viajes, conductores, viaticos, pagos, flota] = await Promise.all([
    apiFetch('/choferes/viajes', { senal }),
    apiFetch('/choferes/conductores', { senal }),
    apiFetch('/choferes/viaticos', { senal }),
    apiFetch('/choferes/pagos', { senal }),
    apiFetch('/choferes/flota', { senal }),
  ]);
  const nombreChofer = (c) => nombrePersonaChofer(c?.personal) ?? (c?.licencia_numero ? `Lic. ${c.licencia_numero}` : null);
  return [
    definirAmbito('choferes-viajes', 'Rutas y viajes',
      ['Chofer', 'Vehículo', 'Categoría', 'Origen', 'Destino', 'Salida', 'Estado', 'Tarifa USD', 'Carga', 'Nota'],
      (viajes ?? []).map((r) => [
        nombreChofer(r.chofer), vehiculoLabel(r.vehiculo), r.categoria_viaje, r.origen, r.destino,
        r.fecha_salida, etiqueta(r), cantidad(r.tarifa_usd), r.carga, r.nota,
      ])),
    definirAmbito('choferes-conductores', 'Expedientes de conductores',
      ['Conductor', 'Licencia', 'N° Licencia', 'Venc. licencia', 'Vehículo', 'Estado', 'Tarifa base USD', 'Observaciones'],
      (conductores ?? []).map((r) => [
        nombreChofer(r), r.licencia_grado, r.licencia_numero, r.licencia_vence,
        vehiculoLabel(r.vehiculo), activo(r.activo), cantidad(r.tarifa_viaje_usd), r.observaciones,
      ])),
    definirAmbito('choferes-viaticos', 'Viáticos de choferes',
      ['Chofer', 'Tipo', 'Concepto', 'Fecha', 'Moneda', 'Monto', 'Estado', 'Nota'],
      (viaticos ?? []).map((r) => [
        nombreChofer(r.chofer), r.tipo, r.concepto, r.fecha, r.moneda || 'USD',
        cantidad(r.monto_moneda ?? r.monto_usd), r.estado ? etiqueta(r) : 'Registrado', r.nota,
      ])),
    definirAmbito('choferes-pagos', 'Pagos y recibos de choferes',
      ['Chofer', 'Fecha', 'Estado', 'Tarifas USD', 'Reembolsos USD', 'Deducciones USD', 'Neto USD', 'Nota'],
      (pagos ?? []).map((r) => [
        nombreChofer(r.chofer), r.created_at, etiqueta(r), cantidad(r.tarifas_usd),
        cantidad(r.reembolsos_usd), cantidad((Number(r.deducciones_usd) || 0) + (Number(r.otras_deducciones_usd) || 0)),
        cantidad(r.neto_usd), r.nota,
      ])),
    definirAmbito('choferes-flota', 'Flota vehicular',
      ['Placa', 'Alias', 'Tipo', 'Marca', 'Modelo', 'Año', 'Color', 'Estado'],
      (flota ?? []).map((r) => [
        r.placa, r.alias, r.tipo, r.marca, r.modelo, cantidad(r.anio), r.color,
        r.estado_flota ? estadoLabel(r.estado_flota) : null,
      ])),
  ];
}

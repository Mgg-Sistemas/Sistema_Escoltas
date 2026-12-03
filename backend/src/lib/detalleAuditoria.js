const modulos = {
  ajustes_sistema: 'Configuración', tasas: 'Tasas de cambio', escoltas: 'Personal',
  permisos: 'Permisos', tipos_permiso: 'Tipos de permiso', asignaciones: 'Asignaciones',
  asistencias: 'Asistencias', turnos: 'Turnos', periodos_nomina: 'Nómina',
  nomina_detalles: 'Nómina', pagos: 'Pagos', profiles: 'Usuarios', roles: 'Roles',
  usuarios_autorizados: 'Usuarios autorizados', anticipos: 'Anticipos',
};

const acciones = {
  INSERT: 'Creó un registro', CREAR: 'Creó un registro', UPDATE: 'Editó un registro',
  ACTUALIZAR: 'Editó un registro', DELETE: 'Eliminó un registro', CERRAR: 'Cerró el período',
  REVISION: 'Revisó el permiso', CAMBIAR_CLAVE: 'Cambió la contraseña',
  CONFIRMAR_CLAVE: 'Confirmó la contraseña', RECUPERAR_CLAVE: 'Recuperó su cuenta',
  RESET_CLAVE: 'Restableció la contraseña', DESBLOQUEAR: 'Desbloqueó el usuario',
  LOGIN_HUELLA: 'Inició sesión con huella', REGISTRAR_HUELLA: 'Registró una huella',
  ELIMINAR_HUELLA: 'Retiró una huella', FACTORY_RESET: 'Restableció el sistema',
  ROTACION_TURNO: 'Cambió el turno', CAMBIO_GRUPO: 'Cambió el grupo',
  PAGO_NOMINA_BATCH: 'Registró pagos de nómina', DELETE_PAPELERA_BATCH: 'Vació registros de la papelera',
  ACTUALIZAR_FIRMA: 'Actualizó la firma',
  ACTUALIZAR_PREGUNTA_SEGURIDAD: 'Actualizó la pregunta de seguridad',
};

// Solo se incluyen datos operativos aptos para el historial. Los campos nuevos
// se incorporan expresamente para evitar publicar secretos o datos de identidad.
const campos = {
  nombre: 'Nombre', nombres: 'Nombres', apellidos: 'Apellidos', codigo: 'Código',
  folio: 'Folio', titulo: 'Título', usuario: 'Usuario', full_name: 'Nombre completo',
  estado: 'Estado', activo: 'Activo', active: 'Activo', role: 'Rol', cargo: 'Cargo',
  tipo: 'Tipo', motivo: 'Motivo', notas_revision: 'Notas de revisión', descripcion: 'Descripción',
  fecha: 'Fecha', fecha_inicio: 'Inicio', fecha_fin: 'Fin', fecha_pago: 'Fecha de pago',
  fecha_ingreso: 'Ingreso', fecha_efectiva: 'Fecha efectiva', horas: 'Horas',
  monto: 'Monto', monto_usd: 'Monto en USD', moneda: 'Moneda', fuente: 'Fuente',
  tasa: 'Tasa', metodo: 'Método de pago', cantidad: 'Cantidad', saldo: 'Saldo',
  sueldo_base: 'Sueldo base', dias_trabajados: 'Días trabajados', bonos: 'Bonos',
  deducciones: 'Deducciones', descuentos: 'Descuentos', horas_extras: 'Horas extras',
  total_neto: 'Total neto', total: 'Total',
  grupo_origen: 'Grupo anterior', grupo_destino: 'Nuevo grupo', device_label: 'Dispositivo',
};

const fuentes = { bcv: 'BCV', binance_p2p: 'Binance P2P', manual: 'Manual' };
const roles = { admin: 'Administrador', supervisor: 'Supervisor', contador: 'Contador', rrhh: 'Recursos Humanos' };
const ajustes = { empresa_nombre: 'Nombre de la empresa', empresa_telefono: 'Teléfono de la empresa',
  empresa_direccion: 'Dirección de la empresa', zona_horaria: 'Zona horaria', moneda_base: 'Moneda base' };
const numero = new Intl.NumberFormat('es-VE', { maximumFractionDigits: 4 });
const fechaCorta = new Intl.DateTimeFormat('es-VE', { dateStyle: 'short', timeZone: 'UTC' });
const objeto = (valor) => valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : null;
const legible = (texto) => String(texto).replace(/_/g, ' ').replace(/^./, (letra) => letra.toUpperCase());

function formatear(campo, valor) {
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (typeof valor === 'number') return numero.format(valor);
  if (typeof valor !== 'string' || !valor.trim()) return null;
  const texto = valor.trim();
  if (/^[\[{]/.test(texto) || /^data:/i.test(texto)) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto) && Number.isFinite(Date.parse(texto))) {
    return fechaCorta.format(new Date(texto));
  }
  if (campo === 'fuente') return Object.hasOwn(fuentes, texto) ? fuentes[texto] : legible(texto);
  if (campo === 'role') return Object.hasOwn(roles, texto) ? roles[texto] : legible(texto);
  if (campo === 'estado' || campo === 'metodo') return legible(texto);
  if (campo === 'folio' && /^\d+$/.test(texto)) return `PER-${texto.padStart(5, '0')}`;
  return texto.length > 240 ? texto.slice(0, 239) + '…' : texto;
}

function tasasPorDia(valor) {
  try {
    const lista = typeof valor === 'string' ? JSON.parse(valor) : valor;
    return new Map((Array.isArray(lista) ? lista : []).filter((r) => objeto(r)
      && /^\d{4}-\d{2}-\d{2}$/.test(r.fecha) && ['USD', 'EUR', 'USDT'].includes(r.moneda)
      && Number(r.tasa) > 0 && Number.isFinite(Number(r.tasa)))
      .map((r) => [`${r.fecha} ${r.moneda}`, r]));
  } catch {
    return new Map();
  }
}

function cambiosTasas(antes, despues) {
  const previas = tasasPorDia(antes?.valor);
  const nuevas = tasasPorDia(despues?.valor);
  const valor = (tasa) => tasa ? `Bs. ${numero.format(Number(tasa.tasa))}${Object.hasOwn(fuentes, tasa.fuente) ? ' · ' + fuentes[tasa.fuente] : ''}` : null;
  return [...new Set([...nuevas.keys(), ...previas.keys()])].sort().reverse().flatMap((clave) => {
    const previo = valor(previas.get(clave));
    const nuevo = valor(nuevas.get(clave));
    const [fecha, moneda] = clave.split(' ');
    return previo === nuevo ? [] : [{ campo: `${moneda} · ${formatear('fecha', fecha)}`, antes: previo, despues: nuevo }];
  });
}

export function describirAuditoria({ tabla, operacion, cambios: datos }) {
  const op = operacion.toUpperCase();
  const cambios = objeto(datos) ?? {};
  const antes = objeto(cambios.old ?? cambios.anterior);
  const despues = objeto(cambios.new ?? cambios.nuevo);
  const ficha = despues ?? antes ?? cambios;
  const historial = tabla === 'ajustes_sistema' && ficha.clave === 'tasas_historial_v1';
  const modulo = historial ? modulos.tasas : Object.hasOwn(modulos, tabla) ? modulos[tabla] : legible(tabla);
  let titulo = Object.hasOwn(acciones, op) ? acciones[op] : legible(operacion.toLowerCase());
  if (historial) titulo = 'Actualizó el historial de tasas';
  else if (tabla === 'tasas') titulo = cambios.accion === 'volver_a_api' ? 'Restauró la tasa automática' : 'Registró una tasa manual';
  else if (tabla === 'permisos' && antes?.estado !== despues?.estado && despues?.estado === 'aprobado') titulo = 'Aprobó el permiso';
  else if (tabla === 'permisos' && antes?.estado !== despues?.estado && despues?.estado === 'rechazado') titulo = 'Rechazó el permiso';

  const referencia = formatear('folio', tabla === 'permisos' && ficha.folio != null ? String(ficha.folio) : null)
    ?? formatear('codigo', ficha.codigo)
    ?? formatear('nombre', [ficha.nombres, ficha.apellidos].filter(Boolean).join(' ') || ficha.full_name || ficha.nombre || ficha.usuario);
  let detalle = historial ? cambiosTasas(antes, despues) : Object.entries(campos).flatMap(([clave, campo]) => {
    const previo = formatear(clave, antes?.[clave]);
    const nuevo = formatear(clave, (despues ?? (antes ? null : cambios))?.[clave]);
    return previo === nuevo ? [] : [{ campo, antes: previo, despues: nuevo }];
  });
  if (tabla === 'ajustes_sistema' && !historial) {
    detalle = Object.entries(ajustes).flatMap(([clave, campo]) => {
      const previo = formatear(clave, antes?.clave === clave ? antes.valor : null);
      const nuevo = formatear(clave, despues?.clave === clave ? despues.valor : cambios[clave]);
      return previo === nuevo ? [] : [{ campo, antes: previo, despues: nuevo }];
    });
  }
  return { modulo, titulo, referencia, detalle, compara: Boolean((antes && despues) || historial) };
}

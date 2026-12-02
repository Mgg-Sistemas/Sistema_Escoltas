import type { Ambito, Fila } from './reporteModuloMoldeable.ts';

interface Campos extends Pick<Ambito, 'entidad' | 'dimensiones' | 'fecha' | 'metricas' | 'moneda'> {}
const catalogo: Record<string, Campos> = {
  personal: { entidad: 'Nombre', dimensiones: ['Clasificación', 'Grado', 'Estado', 'Ubicación operativa'], fecha: 'Ingreso' },
  carnets: { entidad: 'Nombre', dimensiones: ['Clasificación', 'Estado'], fecha: 'Vencimiento' },
  'fichas-administrativas': { entidad: 'Nombre', dimensiones: ['Empresa', 'Cargo', 'Estado'], fecha: 'Ingreso' },
  'anticipos-prestamos': { entidad: 'Personal', dimensiones: ['Tipo', 'Moneda', 'Estado'], fecha: 'Fecha', metricas: ['Otorgado', 'Saldo'], moneda: 'Moneda' },
  'descansos-y-permisos': { entidad: 'Personal', dimensiones: ['Grupo', 'Tipo', 'Estado', 'Vigencia'], fecha: 'Inicio', metricas: ['Días calendario'] },
  'resumen-descansos': { entidad: 'Personal', dimensiones: ['Grupo'], metricas: ['Descansos', 'Días de descanso', 'Días por rotación', 'Días por descanso aprobado'] },
  'turnos-distribucion': { entidad: 'Personal', dimensiones: ['Grupo', 'Destino', 'Turno', 'Estado'], fecha: 'Inicio' },
  asistencias: { entidad: 'Personal', dimensiones: ['Grupo', 'Estado'], fecha: 'Fecha', metricas: ['Horas'] },
  'rotacion-grupos': { entidad: 'Equipo', dimensiones: ['Turno', 'Estado'], fecha: 'Fecha', metricas: ['Presencias'] },
  'rotacion-turnos': { entidad: 'Turno', dimensiones: ['Cobertura'], fecha: 'Fecha', metricas: ['Presencias', 'Mínimos', 'Faltantes'] },
  nomina: { entidad: 'Personal', dimensiones: ['Período', 'Estado'], fecha: 'Inicio del período', metricas: ['Neto USD', 'Sueldo base USD', 'Bonos USD', 'Horas extras USD', 'Deducciones USD'] },
  'recibos-comprobantes': { entidad: 'Personal', dimensiones: ['Período', 'Estado'], fecha: 'Fecha de pago', metricas: ['Neto USD'] },
  pagos: { entidad: 'Personal', dimensiones: ['Método', 'Estado', 'Moneda'], fecha: 'Fecha de pago', metricas: ['Monto'], moneda: 'Moneda' },
  usuarios: { entidad: 'Usuario', dimensiones: ['Rol', 'Estado'], fecha: 'Alta' },
  roles: { entidad: 'Rol', dimensiones: ['Módulo', 'Lectura', 'Escritura', 'Acceso total'] },
  autorizaciones: { entidad: 'Usuario', dimensiones: ['Módulo', 'Acción', 'Estado'], fecha: 'Fecha' },
  auditoria: { entidad: 'Usuario', dimensiones: ['Módulo', 'Operación'], fecha: 'Fecha' },
  'actividad-diaria': { entidad: 'Fecha', fecha: 'Fecha', metricas: ['Sesiones del día'] },
  configuracion: { entidad: 'Categoría', dimensiones: ['Editable', 'Tipo'], fecha: 'Actualizado' },
  tasas: { entidad: 'Moneda', dimensiones: ['Fuente', 'Estado'], fecha: 'Fecha' },
  choferes: { entidad: 'Origen', dimensiones: ['Destino', 'Estado'], fecha: 'Salida' },
  'choferes-viajes': { entidad: 'Chofer', dimensiones: ['Categoría', 'Destino', 'Estado', 'Vehículo'], fecha: 'Salida', metricas: ['Tarifa USD'] },
  'choferes-conductores': { entidad: 'Conductor', dimensiones: ['Licencia', 'Vehículo', 'Estado'], fecha: 'Venc. licencia', metricas: ['Tarifa base USD'] },
  'choferes-viaticos': { entidad: 'Chofer', dimensiones: ['Tipo', 'Moneda', 'Estado'], fecha: 'Fecha', metricas: ['Monto'], moneda: 'Moneda' },
  'choferes-pagos': { entidad: 'Chofer', dimensiones: ['Estado'], fecha: 'Fecha', metricas: ['Neto USD', 'Tarifas USD', 'Reembolsos USD', 'Deducciones USD'] },
  'choferes-flota': { entidad: 'Placa', dimensiones: ['Tipo', 'Marca', 'Estado'] },
  ayuda: { entidad: 'Módulo', dimensiones: ['Tema', 'Destino'] },
  documentos: { entidad: 'Categoría', dimensiones: ['Formato', 'Tipo de archivo'], fecha: 'Fecha de carga' },
};

export function definirAmbito(id: string, titulo: string, columnas: readonly string[], filas: readonly Fila[], aviso?: string): Ambito {
  const campos = catalogo[id];
  const existentes = (lista: readonly string[] = []) => lista.filter((columna) => columnas.includes(columna));
  return {
    id, titulo, columnas, filas, aviso,
    entidad: columnas.includes(campos?.entidad) ? campos.entidad : columnas[0],
    dimensiones: existentes(campos?.dimensiones),
    fecha: campos?.fecha && columnas.includes(campos.fecha) ? campos.fecha : undefined,
    metricas: existentes(campos?.metricas),
    moneda: campos?.moneda && columnas.includes(campos.moneda) ? campos.moneda : undefined,
  };
}

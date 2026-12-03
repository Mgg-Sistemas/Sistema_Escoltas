const TIPOS_VIGENTES = new Set(['Extraordinario', 'Especial', 'Navideño']);

export const tipoPermisoVigente = (tipo) => tipo?.activo === true && TIPOS_VIGENTES.has(tipo.nombre);
export const FORMATOS_SOPORTE_PERMISO = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

import { fechaRotacion } from './rotacion.js';

export const permisoVigenteParaFechas = (permiso) => ['pendiente', 'aprobado'].includes(permiso.estado);

export function permisoEnConflicto(permiso, inicio, fin) {
  if (!permisoVigenteParaFechas(permiso) || !inicio || !fin || fin < inicio) return false;
  const inicioGuardado = permiso.fecha_inicio;
  const finGuardado = permiso.fecha_fin || inicioGuardado;
  return (inicioGuardado <= fin && finGuardado >= inicio)
    || (finGuardado.slice(0, 7) === inicio.slice(0, 7) && fechaRotacion(finGuardado, 1) === inicio)
    || (inicioGuardado.slice(0, 7) === fin.slice(0, 7) && fechaRotacion(fin, 1) === inicioGuardado);
}

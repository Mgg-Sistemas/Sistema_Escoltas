import { fechaRotacion } from './rotacion.js';

export const permisoVigenteParaFechas = (permiso) => ['pendiente', 'aprobado'].includes(permiso.estado);
export const CUPO_PERMISOS_GRUPO = 4;

export function maximoOcupado(permisoGrupo, inicio, fin) {
  if (!inicio || !fin || fin < inicio) return 0;
  const coincidentes = permisoGrupo.filter((p) => p.fecha_inicio <= fin && (p.fecha_fin || p.fecha_inicio) >= inicio);
  const fechas = new Set([inicio, ...coincidentes.map((p) => p.fecha_inicio).filter((fecha) => fecha > inicio)]);
  let maximo = 0;
  for (const fecha of fechas) {
    const personas = new Set(coincidentes.filter((p) => p.fecha_inicio <= fecha && (p.fecha_fin || p.fecha_inicio) >= fecha)
      .map((p) => p.escolta_id));
    maximo = Math.max(maximo, personas.size);
  }
  return maximo;
}

export function permisoEnConflicto(permiso, inicio, fin) {
  if (!permisoVigenteParaFechas(permiso) || !inicio || !fin || fin < inicio) return false;
  const inicioGuardado = permiso.fecha_inicio;
  const finGuardado = permiso.fecha_fin || inicioGuardado;
  return (inicioGuardado <= fin && finGuardado >= inicio)
    || (finGuardado.slice(0, 7) === inicio.slice(0, 7) && fechaRotacion(finGuardado, 1) === inicio)
    || (inicioGuardado.slice(0, 7) === fin.slice(0, 7) && fechaRotacion(fin, 1) === inicioGuardado);
}

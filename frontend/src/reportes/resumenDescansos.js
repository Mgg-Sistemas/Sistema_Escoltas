import { construirMatrizCalendario, nombreTipoPermiso } from '../lib/calendarioImagen.js';

export function resumirDescansos({ escoltas, permisos, tiposPermiso, ...calendario }) {
  const matriz = construirMatrizCalendario({
    ...calendario,
    escoltas,
    permisos: permisos.filter((permiso) => permiso.estado === 'aprobado'),
  });
  const codigos = new Map(escoltas.map(({ id, codigo }) => [id, codigo]));
  const filas = matriz.grupos.flatMap(({ label, filas: integrantes }) => integrantes.map((persona) => {
    let bloques = 0;
    let rotacion = 0;
    let aprobados = 0;
    let anteriorLibre = false;
    persona.tramos.forEach(({ estado, permiso, dias }) => {
      const libreRotacion = estado === 'libre';
      const libreAprobado = permiso && /descanso/i.test(nombreTipoPermiso(permiso, tiposPermiso));
      const libre = Boolean(libreRotacion || libreAprobado);
      if (libre && !anteriorLibre) bloques += 1;
      if (libreRotacion) rotacion += dias;
      if (libreAprobado) aprobados += dias;
      anteriorLibre = libre;
    });
    const codigo = codigos.get(persona.id);
    return [codigo ? `${persona.nombre} · ${codigo}` : persona.nombre, label, bloques, rotacion + aprobados, rotacion, aprobados];
  }));
  return { tituloMes: matriz.tituloMes, filas };
}

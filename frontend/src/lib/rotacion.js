const DIA_MS = 86_400_000;
export const CLAVE_ROTACION = 'rotacion_operativa_v1';
export const MAX_CICLO = 90;

export function leerRotacion(valor) {
  if (!valor) return { activa: null, borrador: null };
  const datos = JSON.parse(valor);
  if (Array.isArray(datos?.grupos) && datos.minimos) return { activa: datos, borrador: null };
  if (datos?.version === 2 && (datos.activa || datos.borrador)) {
    return { activa: datos.activa, borrador: datos.borrador };
  }
  throw new Error('Formato de rotación inválido.');
}

export function fechaRotacion(inicio, dia) {
  return new Date(Date.parse(inicio + 'T00:00:00Z') + dia * DIA_MS).toISOString().slice(0, 10);
}

export function limiteCicloRotacion({ inicio, trabajo, descanso }) {
  const dias = Number(trabajo) + Number(descanso);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio) || !Number.isFinite(Date.parse(inicio))
      || ![trabajo, descanso].every((n) => Number.isInteger(Number(n)) && Number(n) > 0)
      || dias > MAX_CICLO) return null;
  return fechaRotacion(inicio, dias - 1);
}

export function finVigenciaRotacion(plan) {
  const { inicio, fin } = plan;
  const ultimoDia = limiteCicloRotacion(plan);
  return ultimoDia && /^\d{4}-\d{2}-\d{2}$/.test(fin) && Number.isFinite(Date.parse(fin))
    && fin >= inicio && fin <= ultimoDia ? fin : null;
}

function estaLibre(dia, desfase, ciclo, descanso) {
  return ((dia - Number(desfase)) % ciclo + ciclo) % ciclo < descanso;
}

export function descansoProgramado(plan, escoltaId, fecha) {
  const grupo = plan?.grupos?.find((g) => g.miembros.includes(escoltaId));
  if (!grupo || fecha < plan.inicio) return null;
  const fin = finVigenciaRotacion(plan);
  if (!fin || fecha > fin) return null;
  const dia = (Date.parse(fecha + 'T00:00:00Z') - Date.parse(plan.inicio + 'T00:00:00Z')) / DIA_MS;
  const descanso = Number(plan.descanso);
  const trabajo = Number(plan.trabajo);
  if (!Number.isInteger(dia) || !(trabajo > 0 && descanso > 0)) return null;
  return estaLibre(dia, grupo.desfase, trabajo + descanso, descanso);
}

export function permisoEnFecha(permiso, escoltaId, fecha) {
  return permiso.escolta_id === escoltaId && permiso.estado === 'aprobado'
    && permiso.fecha_inicio <= fecha && (permiso.fecha_fin || permiso.fecha_inicio) >= fecha;
}

export function diasSinDescanso(periodo, escoltaId, permisos, rotacion) {
  if (!periodo?.fecha_inicio || !periodo?.fecha_fin || !escoltaId) return null;
  const permisosPersona = permisos.filter((permiso) => permiso.escolta_id === escoltaId);
  let dias = 0;
  for (let fecha = periodo.fecha_inicio; fecha <= periodo.fecha_fin; fecha = fechaRotacion(fecha, 1)) {
    if (descansoProgramado(rotacion, escoltaId, fecha) !== true
      && !permisosPersona.some((permiso) => permisoEnFecha(permiso, escoltaId, fecha))) dias++;
  }
  return dias;
}

export function asignacionEnFecha(asignacion, escoltaId, fecha) {
  const { estado, fecha_inicio, fecha_fin, escolta_id } = asignacion;
  return escolta_id === escoltaId && ['activa', 'activo', 'planificada', 'finalizada'].includes(estado)
    && fecha_inicio <= fecha && (!fecha_fin && estado !== 'finalizada' || (fecha_fin || fecha_inicio) >= fecha);
}

export function calcularRotacion(plan, personal, permisos) {
  const { trabajo, descanso, inicio, grupos, minimos } = plan;
  const ciclo = Number(trabajo) + Number(descanso);
  const activos = new Set(personal.filter(({ estado }) => estado === 'activo').map(({ id }) => id));
  const turnos = Object.entries(minimos).filter(([, minimo]) => Number(minimo) > 0);
  const finCiclo = finVigenciaRotacion(plan);
  if (!finCiclo) return [];

  const cantidadDias = (Date.parse(finCiclo) - Date.parse(inicio)) / DIA_MS + 1;
  const fechas = Array.from({ length: cantidadDias }, (_, dia) => fechaRotacion(inicio, dia));
  const ausencias = fechas.map(() => new Set());
  const inicioMs = Date.parse(inicio);
  for (const permiso of permisos) {
    const fin = permiso.fecha_fin || permiso.fecha_inicio;
    if (permiso.estado !== 'aprobado' || !activos.has(permiso.escolta_id)
      || fin < inicio || permiso.fecha_inicio > finCiclo) continue;
    const desde = Math.max(0, (Date.parse(permiso.fecha_inicio) - inicioMs) / DIA_MS);
    const hasta = Math.min(cantidadDias - 1, (Date.parse(fin) - inicioMs) / DIA_MS);
    for (let dia = desde; dia <= hasta; dia++) ausencias[dia].add(permiso.escolta_id);
  }

  return fechas.map((fecha, dia) => {
    const ausentes = ausencias[dia];
    const cobertura = new Map();
    const estados = grupos.map((grupo) => {
      const libre = estaLibre(dia, grupo.desfase, ciclo, Number(descanso));
      const presentes = libre ? 0 : grupo.miembros.filter((id) => activos.has(id) && !ausentes.has(id)).length;
      cobertura.set(grupo.turno, (cobertura.get(grupo.turno) || 0) + presentes);
      return { libre, presentes };
    });
    return {
      fecha, estados,
      turnos: turnos.map(([id, minimo]) => ({ id, minimo: Number(minimo), presentes: cobertura.get(id) || 0 })),
    };
  });
}

// Los tramos de descanso solapados reciben colores diferentes en el mismo mes.
export function tramosCalendario(filas) {
  const finalesPorColor = [];
  const libres = [];
  const resultado = filas.map(({ estados, permisosPorDia, ...fila }) => {
    const tramos = [];
    estados.forEach((estado, inicio) => {
      const anterior = tramos.at(-1);
      const permiso = permisosPorDia?.[inicio];
      if (anterior?.estado === estado && (permiso ? anterior.permiso?.id === permiso.id : estado === 'libre' || estado === 'activo')) {
        anterior.dias++;
      } else {
        const tramo = { estado, inicio, dias: 1, ...(permiso ? { permiso } : {}) };
        tramos.push(tramo);
        if (estado === 'libre') libres.push(tramo);
      }
    });
    return { ...fila, tramos };
  });
  libres.sort((a, b) => a.inicio - b.inicio || b.dias - a.dias);
  for (const tramo of libres) {
    const libre = finalesPorColor.findIndex((fin) => fin <= tramo.inicio);
    tramo.color = libre < 0 ? finalesPorColor.length : libre;
    finalesPorColor[tramo.color] = tramo.inicio + tramo.dias;
  }
  return resultado;
}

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

function estaLibre(dia, desfase, ciclo, descanso) {
  return ((dia - Number(desfase)) % ciclo + ciclo) % ciclo < descanso;
}

export function descansoProgramado(plan, escoltaId, fecha) {
  const grupo = plan?.grupos?.find((g) => g.miembros.includes(escoltaId));
  if (!grupo || fecha < plan.inicio) return null;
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

export function asignacionEnFecha(asignacion, escoltaId, fecha) {
  const { estado, fecha_inicio, fecha_fin, escolta_id } = asignacion;
  return escolta_id === escoltaId && ['activa', 'activo', 'planificada', 'finalizada'].includes(estado)
    && fecha_inicio <= fecha && (!fecha_fin && estado !== 'finalizada' || (fecha_fin || fecha_inicio) >= fecha);
}

export function disponibilidadDiaria({ escolta, fecha, permisos, asignaciones, registros, rotacion }) {
  if (permisos.some((p) => permisoEnFecha(p, escolta.id, fecha))) return 'permiso';
  if (escolta.estado !== 'activo') return 'noDisponible';
  const libre = descansoProgramado(rotacion, escolta.id, fecha);
  if (libre === true) return 'descanso';
  const asistencia = registros.find((r) => r.escolta_id === escolta.id && r.fecha === fecha);
  if (asistencia && ['ausente', 'justificada'].includes(asistencia.estado)) return 'noDisponible';
  if (asistencia?.check_in && !asistencia.check_out) return 'activo';
  if (asistencia?.check_out) return 'jornadaCerrada';
  if (libre === false || asignaciones.some((a) => asignacionEnFecha(a, escolta.id, fecha))) return 'programado';
  return 'sinProgramacion';
}

export function calcularRotacion(plan, personal, permisos) {
  const { trabajo, descanso, inicio, grupos, minimos } = plan;
  const ciclo = Number(trabajo) + Number(descanso);
  const activos = new Set(personal.filter(({ estado }) => estado === 'activo').map(({ id }) => id));
  const turnos = Object.entries(minimos).filter(([, minimo]) => Number(minimo) > 0);
  const diasValidos = [trabajo, descanso].every((n) => Number.isInteger(Number(n)) && Number(n) > 0);
  if (!diasValidos || ciclo > MAX_CICLO || !/^\d{4}-\d{2}-\d{2}$/.test(inicio) || !Number.isFinite(Date.parse(inicio))) return [];

  return Array.from({ length: ciclo }, (_, dia) => {
    const fecha = fechaRotacion(inicio, dia);
    const ausentes = new Set(permisos.filter((p) => p.estado === 'aprobado' && p.fecha_inicio <= fecha
      && (p.fecha_fin || p.fecha_inicio) >= fecha).map((p) => p.escolta_id));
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
  const resultado = filas.map(({ estados, ...fila }) => {
    const tramos = [];
    estados.forEach((estado, inicio) => {
      const anterior = tramos.at(-1);
      if (estado === 'libre' && anterior?.estado === 'libre') {
        anterior.dias++;
      } else {
        const tramo = { estado, inicio, dias: 1 };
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

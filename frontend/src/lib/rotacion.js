const DIA_MS = 86_400_000;
export const MAX_CICLO = 90;

export function fechaRotacion(inicio, dia) {
  return new Date(Date.parse(inicio + 'T00:00:00Z') + dia * DIA_MS).toISOString().slice(0, 10);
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
      const libre = (dia - (Number(grupo.desfase) % ciclo) + ciclo) % ciclo < Number(descanso);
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

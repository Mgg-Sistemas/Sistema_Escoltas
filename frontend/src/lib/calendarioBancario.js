import { crearCalendarioBancario } from '@sistemas/calendario-bancario';
import { feriadosVE } from '@sistemas/calendario-bancario/feriados-ve';

export const FERIADOS_BANCARIOS_VE = { ...feriadosVE };

const feriadosDinamicos = new Map();
const calendario = crearCalendarioBancario({
  zonaHoraria: 'America/Caracas',
  buscarFeriado: (fecha) => feriadosDinamicos.get(fecha) || FERIADOS_BANCARIOS_VE[fecha],
});

export const {
  hoy: hoyVE, esFeriado: esFeriadoBancario, motivoFeriado: motivoFeriadoBancario,
  esFinDeSemana, esDiaNoBancario, proximoDiaHabil: proximoDiaHabilBancario, diaSemanaNombre,
} = calendario;

export function infoDiaBancario(fechaISO) {
  const dia = calendario.consultar(fechaISO);
  return {
    fecha: dia.fecha,
    esBancario: dia.noBancario,
    esFinDeSemana: dia.finDeSemana,
    esFeriado: dia.feriado,
    motivo: dia.motivo,
    fechaEfectivaBcv: dia.fechaEfectiva,
    diaNombre: dia.diaNombre,
    diaEfectivoNombre: dia.diaEfectivoNombre,
  };
}

export function registrarFeriadoBancario(fechaISO, motivo) {
  const f = String(fechaISO || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(f)) {
    feriadosDinamicos.set(f, String(motivo || '').trim());
  }
}

export function listarFeriadosSudeban(anio) {
  const anioStr = anio ? String(anio) : null;
  const mapa = new Map();
  for (const [f, m] of Object.entries(FERIADOS_BANCARIOS_VE)) {
    if (!anioStr || f.startsWith(anioStr)) mapa.set(f, m);
  }
  for (const [f, m] of feriadosDinamicos.entries()) {
    if (!anioStr || f.startsWith(anioStr)) mapa.set(f, m);
  }
  const lista = [];
  for (const [fecha, motivo] of mapa.entries()) {
    const esNac = /nacional/i.test(motivo);
    const fechaEfectiva = proximoDiaHabilBancario(fecha);
    lista.push({
      fecha,
      motivo: motivo.replace(/\s*\((Feriado Nacional|Lunes Bancario|Feriado Bancario|Víspera de Navidad|Fin de Año)\)\s*/gi, '').trim() || motivo,
      tipo: esNac ? 'nacional' : 'bancario',
      diaNombre: diaSemanaNombre(fecha),
      fechaEfectivaBcv: fechaEfectiva,
      diaEfectivoNombre: diaSemanaNombre(fechaEfectiva),
    });
  }
  return lista.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

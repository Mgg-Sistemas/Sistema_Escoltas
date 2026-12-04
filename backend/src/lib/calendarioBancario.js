import { crearCalendarioBancario } from '@sistemas/calendario-bancario';
import { feriadosVE } from '@sistemas/calendario-bancario/feriados-ve';

export const FERIADOS_BANCARIOS_VE = { ...feriadosVE };

const calendario = crearCalendarioBancario({
  zonaHoraria: 'America/Caracas',
  buscarFeriado: (fecha) => FERIADOS_BANCARIOS_VE[fecha],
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

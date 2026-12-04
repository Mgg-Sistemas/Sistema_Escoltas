export interface ConfiguracionCalendario {
  buscarFeriado(fecha: string): string | null | undefined;
  zonaHoraria: string;
  reloj?: () => Date;
}

export interface DiaBancario {
  fecha: string;
  noBancario: boolean;
  finDeSemana: boolean;
  feriado: boolean;
  motivo: string | null;
  fechaEfectiva: string;
  diaNombre: string;
  diaEfectivoNombre: string;
}

export interface CalendarioBancario {
  hoy(): string;
  motivoFeriado(fecha: string): string | null;
  esFeriado(fecha: string): boolean;
  esFinDeSemana(fecha: string): boolean;
  diaSemanaNombre(fecha: string): string;
  esDiaNoBancario(fecha: string): boolean;
  proximoDiaHabil(fecha: string): string;
  consultar(fecha?: string): DiaBancario;
}

export function crearCalendarioBancario(config: ConfiguracionCalendario): CalendarioBancario;

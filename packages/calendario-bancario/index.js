const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const fechaCivil = (valor) => String(valor || '').slice(0, 10);

function fechaUtc(valor) {
  const partes = fechaCivil(valor).split('-').map(Number);
  if (partes.length !== 3 || partes.some(Number.isNaN)) return null;
  const [anio, mes, dia] = partes;
  return new Date(Date.UTC(anio, mes - 1, dia, 12));
}

/** Las reglas consumen solo un catálogo y un reloj suministrados por el adaptador. */
export function crearCalendarioBancario({ buscarFeriado, zonaHoraria, reloj = () => new Date() }) {
  const formato = new Intl.DateTimeFormat('sv-SE', { timeZone: zonaHoraria });
  const hoy = () => formato.format(reloj());
  const motivoFeriado = (fecha) => buscarFeriado(fechaCivil(fecha)) || null;
  const esFeriado = (fecha) => Boolean(motivoFeriado(fecha));
  const esFinDeSemana = (fecha) => [0, 6].includes(fechaUtc(fecha)?.getUTCDay());
  const diaSemanaNombre = (fecha) => DIAS[fechaUtc(fecha)?.getUTCDay()] || '';
  const esDiaNoBancario = (fecha) => esFinDeSemana(fecha) || esFeriado(fecha);

  function proximoDiaHabil(fecha) {
    const cursor = fechaUtc(fecha);
    if (!cursor) return fecha;
    for (let i = 0; i < 15; i++) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      const candidato = cursor.toISOString().slice(0, 10);
      if (!esDiaNoBancario(candidato)) return candidato;
    }
    return fecha;
  }

  function consultar(fecha) {
    const f = fechaCivil(fecha || hoy());
    const finDeSemana = esFinDeSemana(f);
    const motivo = motivoFeriado(f);
    const feriado = Boolean(motivo);
    const noBancario = finDeSemana || feriado;
    const fechaEfectiva = noBancario ? proximoDiaHabil(f) : f;
    return {
      fecha: f,
      noBancario,
      finDeSemana,
      feriado,
      motivo: motivo || (finDeSemana ? 'Fin de semana' : null),
      fechaEfectiva,
      diaNombre: diaSemanaNombre(f),
      diaEfectivoNombre: diaSemanaNombre(fechaEfectiva),
    };
  }

  return { hoy, motivoFeriado, esFeriado, esFinDeSemana, diaSemanaNombre, esDiaNoBancario, proximoDiaHabil, consultar };
}

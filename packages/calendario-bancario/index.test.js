import assert from 'node:assert/strict';
import test from 'node:test';
import { crearCalendarioBancario } from './index.js';

test('consulta la fecha del reloj en la zona configurada', () => {
  const zonaHoraria = 'America/Caracas';
  for (const [instante, esperado] of [['2026-12-03T03:59:59Z', '2026-12-02'], ['2026-12-03T04:00:00Z', '2026-12-03']]) {
    const calendario = crearCalendarioBancario({ zonaHoraria, buscarFeriado: () => null, reloj: () => new Date(instante) });
    assert.equal(calendario.consultar().fecha, esperado);
  }
});

test('salta cierres consecutivos y cada instancia usa su catálogo', () => {
  const feriados = { '2026-12-07': 'Cierre de prueba', '2026-12-08': 'Otro cierre' };
  const config = { zonaHoraria: 'UTC' };
  const calendario = crearCalendarioBancario({ ...config, buscarFeriado: (fecha) => feriados[fecha] });
  assert.equal(calendario.consultar('2026-12-05').fechaEfectiva, '2026-12-09');
  assert.equal(calendario.consultar('2026-12-07').motivo, 'Cierre de prueba');
  assert.equal(calendario.proximoDiaHabil('inválida'), 'inválida');
  assert.equal(crearCalendarioBancario({ ...config, buscarFeriado: () => null }).proximoDiaHabil('2026-12-05'), '2026-12-07');
});

test('respeta el límite de búsqueda incluso con un catálogo sin días hábiles', () => {
  const calendario = crearCalendarioBancario({ zonaHoraria: 'UTC', buscarFeriado: () => 'Cerrado' });
  assert.equal(calendario.proximoDiaHabil('2026-12-01'), '2026-12-01');
});

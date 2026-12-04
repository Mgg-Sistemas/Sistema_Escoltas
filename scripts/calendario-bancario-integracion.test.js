import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as web from '../frontend/src/lib/calendarioBancario.js';
import * as api from '../backend/src/lib/calendarioBancario.js';

test('el calendario conserva las 77 entradas y los resultados de ambos consumidores', () => {
  const fechas = Object.keys(api.FERIADOS_BANCARIOS_VE);
  assert.equal(fechas.length, 77);
  assert.deepEqual(web.FERIADOS_BANCARIOS_VE, api.FERIADOS_BANCARIOS_VE);
  const huella = createHash('sha256').update(JSON.stringify(fechas.map((fecha) => api.infoDiaBancario(fecha)))).digest('hex');
  assert.equal(huella, 'dedc1e8f983288f88962fcbf2aa48f2ef063116d3506b83c39866c696bf5b6d8');
  for (const fecha of fechas) assert.deepEqual(web.infoDiaBancario(fecha), api.infoDiaBancario(fecha));
});

test('la fecha efectiva cruza fines de semana, feriados y el fin de año', () => {
  for (const calendario of [web, api]) {
    assert.equal(calendario.infoDiaBancario('2026-12-02').esBancario, false);
    assert.equal(calendario.infoDiaBancario('2026-11-21').fechaEfectivaBcv, '2026-11-24');
    assert.equal(calendario.infoDiaBancario('2026-12-31').fechaEfectivaBcv, '2027-01-04');
    assert.equal(calendario.proximoDiaHabilBancario('inválida'), 'inválida');
    assert.equal(calendario.diaSemanaNombre('inválida'), '');
  }
});

test('la variación web queda en memoria y no altera el catálogo de la API', () => {
  const fecha = '2026-12-03';
  web.registrarFeriadoBancario(fecha, 'Ejemplo sintético');
  assert.equal(web.infoDiaBancario(fecha).motivo, 'Ejemplo sintético');
  assert.equal(api.infoDiaBancario(fecha).motivo, null);
  assert.ok(web.listarFeriadosSudeban(2026).some((fila) => fila.fecha === fecha));
});

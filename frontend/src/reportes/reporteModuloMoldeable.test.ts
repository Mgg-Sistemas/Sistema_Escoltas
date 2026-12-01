import assert from 'node:assert/strict';
import test from 'node:test';
import { definirAmbito } from './catalogoReportes.ts';
import {
  atajosFecha,
  columnasDe,
  DETALLE,
  fechaReporte,
  formatearCeldaReporte,
  gruposDe,
  moldearReporte,
  opcionesDe,
  preferenciasSeguras,
} from './reporteModuloMoldeable.ts';
import type { Ambito } from './reporteModuloMoldeable.ts';

const ambito: Ambito = {
  id: 'prueba', titulo: 'Prueba', entidad: 'Personal', dimensiones: ['Estado', 'Equipo'],
  fecha: 'Fecha', metricas: ['Monto'],
  columnas: ['Personal', 'Estado', 'Equipo', 'Fecha', 'Monto', 'Observación'],
  filas: [
    ['Áñez', 'Aprobado', 'Uno', '2026-12-01T03:59:59Z', -10, 'Reintegro'],
    ['Áñez', 'Aprobado', 'Uno', '2026-12-01T04:00:00Z', 30, 'Primero'],
    ['Peña', 'Aprobado', 'Uno', '2026-12-01', 0, 'Segundo'],
    ['Peña', 'Pendiente', 'Dos', '2026-12-01', 50, 'Tercero'],
    ['María', 'Aprobado', 'Dos', null, null, null],
    [null, null, null, '2026-12-02', null, 'Sin categoría'],
  ],
};
const vacios = { desde: '', hasta: '', valores: {} };
const ejecutar = (guardado?: unknown, filtros = vacios) => moldearReporte(ambito, filtros, preferenciasSeguras(ambito, guardado));

test('detalle combina filtros y respeta los límites inclusivos de Caracas', () => {
  const modelo = ejecutar({ columnas: ['Observación', 'Monto'], ordenar: 'Monto', direccion: 'asc' },
    { desde: '2026-12-01', hasta: '2026-12-01', valores: { Estado: ['Aprobado'], Equipo: ['Uno', 'Dos'], Personal: ['Áñez', 'Peña'] } });
  assert.deepEqual(modelo.filas, [['Segundo', 0], ['Primero', 30]]);
  assert.equal(modelo.totales[1], 30);
  assert.deepEqual(modelo.kpis, [['Registros', 2], ['Personal · distintos', 2], ['Monto', 30], ['Promedio Monto', 15]]);
  assert.equal(fechaReporte('2026-12-01T03:59:59Z'), '2026-11-30');
  assert.equal(fechaReporte('2026-02-30'), '');
  assert.deepEqual(atajosFecha('2026-01-01')[1], ['Mes anterior', '2025-12-01', '2025-12-31']);
  assert.deepEqual(atajosFecha('2026-01-01')[2], ['Últimos 7 días', '2025-12-26', '2026-01-01']);
  assert.deepEqual(atajosFecha('2026-01-01')[3], ['Últimos 30 días', '2025-12-03', '2026-01-01']);
  assert.deepEqual(atajosFecha('2026-01-01')[4], ['Año actual', '2026-01-01', '2026-12-31']);
});

test('cada filtro individual incluye y excluye correctamente y al limpiar vuelve al total', () => {
  const soloPendiente = ejecutar({}, { desde: '', hasta: '', valores: { Estado: ['Pendiente'] } });
  assert.equal(soloPendiente.cantidad, 1);
  assert.equal(soloPendiente.totales[4], 50);

  const soloSinDato = ejecutar({}, { desde: '', hasta: '', valores: { Estado: ['Sin dato'] } });
  assert.equal(soloSinDato.cantidad, 1);
  assert.equal(soloSinDato.filas[0][5], 'Sin categoría');

  const desdeDic2 = ejecutar({}, { desde: '2026-12-02', hasta: '', valores: {} });
  assert.equal(desdeDic2.cantidad, 1);

  const hastaNov30 = ejecutar({}, { desde: '', hasta: '2026-11-30', valores: {} });
  assert.equal(hastaNov30.cantidad, 1);
  assert.equal(hastaNov30.totales[4], -10);

  const limpio = ejecutar({}, vacios);
  assert.equal(limpio.cantidad, 6);
  assert.equal(limpio.totales[4], 70);
});

test('agrupar conserva recuentos y métricas (incluso con filtros activos) y quita campos de detalle', () => {
  const filtroActivo = { desde: '', hasta: '', valores: { Estado: ['Aprobado', 'Pendiente'] } };
  const baseDetallado = ejecutar({ grupo: DETALLE }, filtroActivo);
  assert.equal(baseDetallado.cantidad, 5);
  assert.equal(baseDetallado.totales[4], 70);

  for (const grupo of gruposDe(ambito).slice(1)) {
    const modelo = ejecutar({ grupo, columnas: ['Observación', 'Fecha'] });
    assert.deepEqual(modelo.columnas, ['Grupo', 'Registros', 'Participación (%)', 'Monto']);
    assert.ok(!columnasDe(ambito, grupo).includes('Observación'));
    assert.equal(modelo.filas.reduce((suma, fila) => suma + Number(fila[1]), 0), 6);
    assert.equal(modelo.filas.reduce((suma, fila) => suma + Number(fila[3] ?? 0), 0), 70);
    assert.deepEqual(modelo.totales, ['TOTAL', 6, 100, 70]);
    assert.ok(Math.abs(modelo.filas.reduce((suma, fila) => suma + Number(fila[2]), 0) - 100) < 0.04);
    assert.ok(modelo.filas.some(([nombre]) => nombre === 'Sin dato'));

    const conFiltro = ejecutar({ grupo }, filtroActivo);
    assert.equal(conFiltro.filas.reduce((suma, fila) => suma + Number(fila[1]), 0), baseDetallado.cantidad);
    assert.equal(conFiltro.filas.reduce((suma, fila) => suma + Number(fila[3] ?? 0), 0), baseDetallado.totales[4]);
  }
  assert.deepEqual(opcionesDe(ambito).find(({ nombre }) => nombre === 'Estado')?.opciones,
    [['Aprobado', 4], ['Pendiente', 1], ['Sin dato', 1]]);
});

test('ordenamiento numérico manda nulos al final tanto en ascendente como descendente', () => {
  const desc = ejecutar({ columnas: ['Observación', 'Monto'], ordenar: 'Monto', direccion: 'desc' });
  assert.deepEqual(desc.filas.map((f) => f[1]), [50, 30, 0, -10, null, null]);

  const asc = ejecutar({ columnas: ['Observación', 'Monto'], ordenar: 'Monto', direccion: 'asc' });
  assert.deepEqual(asc.filas.map((f) => f[1]), [-10, 0, 30, 50, null, null]);
});

test('vacíos, nulos, ceros, negativos, división por cero y preferencias inválidas recuperan valores seguros', () => {
  const modelo = ejecutar({ grupo: 'Borrado', columnas: null, direccion: 'no', orientacion: false, presentacion: 99 },
    { desde: '', hasta: '', valores: { Equipo: ['No existe'] } });
  assert.equal(modelo.agrupacion, 'Detalle');
  assert.deepEqual(modelo.columnas, ambito.columnas);
  assert.deepEqual(modelo.filas, []);
  assert.deepEqual(modelo.kpis.slice(-2), [['Monto', null], ['Promedio Monto', null]]);
  assert.equal(preferenciasSeguras(ambito, { presentacion: 'fichas', orientacion: 'portrait' }).presentacion, 'fichas');
  assert.equal(preferenciasSeguras(ambito, 'corrupto').orientacion, 'auto');
  assert.equal(ejecutar({ grupo: 'Estado' }, { ...vacios, desde: '2026-12-03' }).totales[2], 0);

  // Denominador 0 (todos nulos) vs suma exactamente 0 (-10 + 10 = 0)
  const sumaCero: Ambito = {
    ...ambito,
    filas: [
      ['Áñez', 'Aprobado', 'Uno', '2026-12-01', -10, 'Ajuste -'],
      ['Peña', 'Aprobado', 'Uno', '2026-12-01', 10, 'Ajuste +'],
    ],
  };
  const resCero = moldearReporte(sumaCero, vacios, preferenciasSeguras(sumaCero));
  assert.equal(resCero.totales[4], 0);
  assert.deepEqual(resCero.kpis.slice(-2), [['Monto', 0], ['Promedio Monto', 0]]);
  assert.equal(formatearCeldaReporte(null), '—');
  assert.equal(formatearCeldaReporte(0), '0');
});

test('no suma monedas distintas y desglosa KPIs y totales ordenadamente por moneda', () => {
  const a: Ambito = { ...ambito, moneda: 'Equipo', filas: ambito.filas.slice(1, 4) };
  const modelo = moldearReporte(a, vacios, preferenciasSeguras(a, { grupo: 'Personal' }));
  assert.equal(modelo.monedasMixtas, true);
  assert.equal(modelo.totales.at(-1), null);
  assert.deepEqual(modelo.kpis.filter(([k]) => k.startsWith('Monto')), [['Monto · Dos', 50], ['Monto · Uno', 30]]);
  assert.deepEqual(modelo.totalesPorMoneda, [['TOTAL · Dos', null, null, 50], ['TOTAL · Uno', null, null, 30]]);
});

test('todos los ámbitos del catálogo tienen al menos 3 agrupaciones reales además de Detalle', () => {
  const muestras: [string, string[]][] = [
    ['personal', ['Código', 'Grado', 'Nombre', 'Clasificación', 'Cédula', 'Dirección', 'Estado', 'Ingreso']],
    ['carnets', ['Nombre', 'Código', 'Clasificación', 'Vencimiento', 'Estado']],
    ['fichas-administrativas', ['Ficha', 'Nombre', 'Cargo', 'Empresa', 'Estado', 'Ingreso']],
    ['anticipos-prestamos', ['Personal', 'Tipo', 'Moneda', 'Otorgado', 'Cuotas', 'Saldo', 'Estado', 'Fecha']],
    ['descansos-y-permisos', ['Personal', 'Tipo', 'Inicio', 'Fin', 'Estado', 'Motivo']],
    ['turnos-distribucion', ['Personal', 'Destino', 'Turno', 'Inicio', 'Fin', 'Estado']],
    ['asistencias', ['Personal', 'Fecha', 'Estado', 'Horas', 'Entrada', 'Salida']],
    ['rotacion-grupos', ['Equipo', 'Turno', 'Estado', 'Fecha', 'Presencias']],
    ['rotacion-turnos', ['Turno', 'Cobertura', 'Fecha', 'Presencias', 'Mínimos', 'Faltantes']],
    ['nomina', ['Personal', 'Período', 'Inicio del período', 'Estado', 'Neto USD', 'Sueldo base USD', 'Bonos USD', 'Horas extras USD', 'Deducciones USD']],
    ['recibos-comprobantes', ['Personal', 'Período', 'Fecha de pago', 'Estado', 'Neto USD']],
    ['pagos', ['Personal', 'Período', 'Fecha de pago', 'Método', 'Estado', 'Moneda', 'Monto']],
    ['usuarios', ['Usuario', 'Nombre', 'Rol', 'Estado', 'Alta']],
    ['roles', ['Rol', 'Módulo', 'Lectura', 'Escritura', 'Acceso total']],
    ['autorizaciones', ['Usuario', 'Módulo', 'Acción', 'Estado', 'Fecha']],
    ['auditoria', ['Fecha', 'Módulo', 'Operación', 'Usuario', 'Registro']],
    ['configuracion', ['Ajuste', 'Categoría', 'Editable', 'Tipo', 'Actualizado']],
    ['tasas', ['Moneda', 'Fecha', 'Fuente', 'Estado', 'Tasa', 'Motivo']],
    ['choferes-viajes', ['Chofer', 'Vehículo', 'Categoría', 'Origen', 'Destino', 'Salida', 'Estado', 'Tarifa USD', 'Carga', 'Nota']],
    ['choferes-conductores', ['Conductor', 'Licencia', 'N° Licencia', 'Venc. licencia', 'Vehículo', 'Estado', 'Tarifa base USD', 'Observaciones']],
    ['choferes-viaticos', ['Chofer', 'Tipo', 'Concepto', 'Fecha', 'Moneda', 'Monto', 'Estado', 'Nota']],
    ['choferes-pagos', ['Chofer', 'Fecha', 'Estado', 'Tarifas USD', 'Reembolsos USD', 'Deducciones USD', 'Neto USD', 'Nota']],
    ['choferes-flota', ['Placa', 'Alias', 'Tipo', 'Marca', 'Modelo', 'Año', 'Color', 'Estado']],
    ['ayuda', ['Tema', 'Módulo', 'Destino', 'Pasos']],
    ['documentos', ['Categoría', 'Formato', 'Tipo de archivo', 'Fecha de carga', 'Archivo']],
  ];
  for (const [id, columnas] of muestras) {
    const def = definirAmbito(id, id, columnas, []);
    const grupos = gruposDe(def);
    assert.ok(grupos.length >= 4, `Ámbito "${id}" solo tiene ${grupos.length - 1} agrupaciones: ${grupos.join(', ')}`);
  }
});

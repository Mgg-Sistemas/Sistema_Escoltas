import assert from 'node:assert/strict';
import test from 'node:test';
import { construirMatrizCalendario, nombreTipoPermiso } from '../lib/calendarioImagen.js';

const ESCOLTAS = [
  { id: '1', nombres: 'Carlos', apellidos: 'Pérez', codigo: 'ESC-01', notas: '[CAT:escolta]', estado: 'activo' },
  { id: '2', nombres: 'Ana', apellidos: 'Gómez', codigo: 'SEG-01', notas: '[CAT:seguridad]', estado: 'activo' },
  { id: '3', nombres: 'Luis', apellidos: 'Díaz', codigo: 'CHO-01', notas: '', estado: 'activo' },
  { id: '4', nombres: 'Marta', apellidos: 'Rojas', codigo: 'ESC-02', notas: '[CAT:vip]', estado: 'inactivo' },
];

const CATEGORIAS = [{ id: 'vip', label: 'ESCOLTA VIP' }];

const PERMISOS = [
  { id: 'p1', escolta_id: '1', tipo_id: 'post-turno', fecha_inicio: '2026-12-02', fecha_fin: '2026-12-03', estado: 'aprobado' },
  { id: 'p2', escolta_id: '2', fecha_inicio: '2026-12-05', fecha_fin: '2026-12-05', estado: 'pendiente' },
];

const ASIGNACIONES = [
  { escolta_id: '2', fecha_inicio: '2026-12-01', fecha_fin: '2026-12-10', estado: 'activa' },
];

test('construirMatrizCalendario agrupa por grupos de Personal en modo todos', () => {
  const matriz = construirMatrizCalendario({
    escoltas: ESCOLTAS,
    permisos: PERMISOS,
    asignaciones: ASIGNACIONES,
    rotacion: null,
    categorias: CATEGORIAS,
    mes: '2026-12',
    grupoId: 'todos',
  });

  assert.equal(matriz.fechas.length, 31);
  assert.equal(matriz.totalPersonal, 4);
  assert.deepEqual(
    matriz.grupos.map((g) => g.label),
    ['LANCERO', 'KAIBIL', 'PACHACUTE', 'ESCOLTA VIP'],
  );

  const lancero = matriz.grupos[0].filas[0];
  assert.equal(lancero.tramos[1].estado, 'permiso_aprobado');
  assert.equal(nombreTipoPermiso(lancero.tramos[1].permiso, { 'post-turno': { nombre: 'Descanso de guardia (Post-Turno)' } }), 'Descanso de guardia (Post-Turno)');
  assert.equal(lancero.tramos[1].dias, 2);

  const kaibil = matriz.grupos[1].filas[0];
  assert.equal(kaibil.tramos.find(({ inicio }) => inicio === 4)?.estado, 'permiso_pendiente');
  assert.equal(kaibil.tramos[0].estado, 'activo');
});

test('construirMatrizCalendario filtra correctamente por un grupo específico', () => {
  const matriz = construirMatrizCalendario({
    escoltas: ESCOLTAS,
    permisos: PERMISOS,
    asignaciones: ASIGNACIONES,
    rotacion: null,
    categorias: CATEGORIAS,
    mes: '2026-12',
    grupoId: 'seguridad',
  });

  assert.equal(matriz.totalPersonal, 1);
  assert.equal(matriz.grupos.length, 1);
  assert.equal(matriz.grupos[0].label, 'KAIBIL');
  assert.equal(matriz.grupoLabel, 'KAIBIL');
});

test('construirMatrizCalendario combina los filtros de grupo, nombre y estado del módulo', () => {
  const base = { escoltas: ESCOLTAS, permisos: PERMISOS, asignaciones: ASIGNACIONES, mes: '2026-12' };
  const filtrada = construirMatrizCalendario({ ...base, busqueda: 'carlos', filtroEstado: 'permiso_aprobado' });
  assert.equal(filtrada.totalPersonal, 1);
  assert.equal(filtrada.grupos[0].filas[0].id, '1');
  assert.equal(construirMatrizCalendario({ ...base, grupoId: 'seguridad', filtroEstado: 'permiso_aprobado' }).totalPersonal, 0);
});

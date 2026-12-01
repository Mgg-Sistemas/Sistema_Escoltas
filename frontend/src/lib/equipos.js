import { Shield, ShieldAlert, ShieldCheck, UsersRound } from 'lucide-react';

// Categorías oficiales dentro de Personal de Seguridad
const CATEGORIAS_PERSONAL = [
  { id: 'todos', label: 'Todos los Equipos', icon: UsersRound, countKey: 'todos' },
  { id: 'escolta', label: 'LANCERO', icon: Shield, countKey: 'escolta' },
  { id: 'seguridad', label: 'KAIBIL', icon: ShieldCheck, countKey: 'seguridad' },
  { id: 'chofer', label: 'PACHACUTE', icon: ShieldAlert, countKey: 'chofer' },
];

export function catalogoEquipos(categoriasNuevas) {
  const nombres = new Map(categoriasNuevas.map((categoria) => [categoria.id, categoria]));
  return [
    ...CATEGORIAS_PERSONAL.map((c) => ({ ...c, ...nombres.get(c.id) })),
    ...categoriasNuevas.filter(({ id }) => !CATEGORIAS_PERSONAL.some((c) => c.id === id))
      .map((categoria) => ({ ...categoria, icon: Shield, countKey: categoria.id })),
  ];
}

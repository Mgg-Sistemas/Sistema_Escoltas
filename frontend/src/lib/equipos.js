import { Shield, ShieldAlert, ShieldCheck, UsersRound } from 'lucide-react';

// Categorías oficiales dentro de Personal de Seguridad
const CATEGORIAS_PERSONAL = [
  { id: 'todos', label: 'Todos los Equipos', icon: UsersRound, countKey: 'todos' },
  { id: 'escolta', label: 'LANCERO', icon: Shield, countKey: 'escolta' },
  { id: 'seguridad', label: 'KAIBIL', icon: ShieldCheck, countKey: 'seguridad' },
  { id: 'chofer', label: 'PACHACUTE', icon: ShieldAlert, countKey: 'chofer' },
];

export function siguienteCodigoEquipo(equipo, fichas) {
  const prefijoOficial = { escolta: 'LAN', seguridad: 'KAI', chofer: 'PAC' }[equipo.id];
  const etiqueta = equipo.label.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
  const prefijo = prefijoOficial || (etiqueta === 'TROPA-GT-MINA' ? 'TROPA-GT' : etiqueta.slice(0, 38).replace(/-$/, '')) || 'EQ';
  let ultimo = 0;
  for (const ficha of fichas) {
    const codigo = ficha.codigo?.trim().toUpperCase();
    if (!codigo?.startsWith(prefijo + '-')) continue;
    const numero = codigo.slice(prefijo.length + 1);
    if (/^\d{1,10}$/.test(numero)) ultimo = Math.max(ultimo, Number(numero));
  }
  return prefijo + '-' + String(ultimo + 1).padStart(prefijoOficial ? 4 : 3, '0');
}

export function catalogoEquipos(categoriasNuevas) {
  const nombres = new Map(categoriasNuevas.map((categoria) => [categoria.id, categoria]));
  return [
    ...CATEGORIAS_PERSONAL.map((c) => ({ ...c, ...nombres.get(c.id) })),
    ...categoriasNuevas.filter(({ id }) => !CATEGORIAS_PERSONAL.some((c) => c.id === id))
      .map((categoria) => ({ ...categoria, icon: Shield, countKey: categoria.id })),
  ];
}

export const INICIO_TELEFONO = '/?telefono=1';

export const VISTAS_TELEFONO = [
  { modulo: 'distribucion', ruta: '/distribucion', etiqueta: 'Turnos' },
  { modulo: 'permisos', ruta: '/permisos', etiqueta: 'Permisos' },
  { modulo: 'escoltas', ruta: '/escoltas', etiqueta: 'Personal' },
  { modulo: 'rrhh', ruta: '/rrhh', etiqueta: 'RR. HH.' },
  { modulo: 'nomina', ruta: '/nomina', etiqueta: 'Nómina' },
];

export function esTelefono(navegador = globalThis.navigator, pantalla = globalThis.screen, ventana = globalThis.window) {
  if (navegador?.userAgentData?.mobile || /iPhone|iPod|Android.*Mobile|Windows Phone|Opera Mini/i.test(navegador?.userAgent || '')) return true;
  const ladoCorto = Math.min(pantalla?.width, pantalla?.height);
  return ladoCorto > 0 && ladoCorto <= 600 && Boolean(ventana?.matchMedia?.('(pointer: coarse)').matches);
}

export function resolverVistasTelefono(items, configuracion, rol) {
  const asignadas = configuracion?.vistas_telefono ?? [];
  const restringido = configuracion?.solo_telefono === true || asignadas.length > 0;

  const tienePantalla = (modulo) => {
    const permiso = configuracion?.permisos?.[modulo];
    const tieneLectura = rol === 'admin' || permiso?.lectura === true || permiso?.full === true;
    return tieneLectura && (!restringido || asignadas.includes(modulo));
  };
  const descansos = items.find(({ to }) => to === '/permisos');
  const secciones = (descansos?.modulos || []).filter(tienePantalla);
  const nomina = items.find(({ to }) => to === '/nomina');
  const seccionesNomina = (nomina?.modulos || []).filter(tienePantalla);
  const vistas = VISTAS_TELEFONO.flatMap(({ modulo, ruta, etiqueta }) => {
    if (modulo === 'distribucion') {
      return secciones.length ? [{ ...descansos, etiqueta: 'Descansos y Permisos', secciones }] : [];
    }
    if (modulo === 'permisos' || modulo === 'rrhh') return [];
    if (modulo === 'nomina') return seccionesNomina.length
      ? [{ ...nomina, etiqueta: 'Nómina, Pagos y Recibos', secciones: seccionesNomina }] : [];
    const item = items.find(({ to }) => to === ruta);
    return item && tienePantalla(modulo) ? [{ ...item, etiqueta }] : [];
  });
  if (!restringido) {
    const incluidas = new Set(['/', ...vistas.map(({ to }) => to)]);
    vistas.push(...items.filter(({ to, modulo }) => !incluidas.has(to) && modulo && tienePantalla(modulo)));
  }
  return vistas;
}

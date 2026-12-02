export const PREGUNTAS_SEGURIDAD = [
  { value: 'nacimiento', label: 'Lugar de nacimiento' },
  { value: 'segundo_nombre', label: 'Segundo Nombre' },
  { value: 'color', label: 'Color favorito' },
  { value: 'carro', label: 'Modelo de carro' },
  { value: 'mascota', label: 'Nombre de su mascota' },
  { value: 'futbol', label: 'Equipo de futbol' },
];

export function generarCodigoRecuperacion() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0'))
    .join('').toUpperCase().match(/.{4}/g).join('-');
}

import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derivar = promisify(scrypt);
export const PREGUNTAS = ['nacimiento', 'segundo_nombre', 'color', 'carro', 'mascota', 'futbol'];
export const normalizarRespuesta = (valor) => valor.trim().normalize('NFKC').toLocaleLowerCase('es').replace(/\s+/g, ' ');
export const normalizarCodigo = (valor) => valor.trim().toUpperCase().replace(/[\s-]/g, '');
export const digest = (valor) => createHash('sha256').update(valor).digest('hex');

export async function prepararRespuesta(respuesta) {
  const sal = randomBytes(16).toString('hex');
  return { sal, respuesta_hash: (await derivar(normalizarRespuesta(respuesta), sal, 64)).toString('hex') };
}

export async function coincideRespuesta(datos, pregunta, respuesta, codigo) {
  const real = await derivar(normalizarRespuesta(respuesta), datos?.sal || 'respuesta-ficticia', 64);
  const esperado = Buffer.from(datos?.respuesta_hash || '00'.repeat(64), 'hex');
  const codigoReal = Buffer.from(digest(normalizarCodigo(codigo)), 'hex');
  const codigoEsperado = Buffer.from(datos?.codigo_hash || '00'.repeat(32), 'hex');
  const respuestaCorrecta = esperado.length === real.length && timingSafeEqual(real, esperado);
  const codigoCorrecto = codigoEsperado.length === codigoReal.length && timingSafeEqual(codigoReal, codigoEsperado);
  return Boolean(datos && !datos.usado_at && datos.pregunta === pregunta && respuestaCorrecta && codigoCorrecto);
}

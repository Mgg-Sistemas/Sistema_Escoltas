import { useEffect, useRef } from 'react';
import { useRealtime } from '../context/RealtimeContext.jsx';

/**
 * Recarga una pantalla cuando llegan cambios de las tablas indicadas.
 * Agrupa eventos con un pequeño debounce para no disparar muchas consultas
 * cuando una operación escribe en varias tablas a la vez.
 *
 * @param {() => void|Promise<void>} recargar función `cargar` de la pantalla
 * @param {{ tablas?: string[], debounce?: number, enabled?: boolean, filtro?: (evento: object) => boolean }} opciones
 */
export function useRealtimeRecarga(recargar, { tablas = [], debounce = 350, enabled = true, filtro } = {}) {
  const { conectado, suscribirseCambios } = useRealtime();
  const conectadoRef = useRef(conectado);
  conectadoRef.current = conectado;
  const recargarRef = useRef(recargar);
  recargarRef.current = recargar;
  const filtroRef = useRef(filtro);
  filtroRef.current = filtro;

  const claveTablas = tablas.join('|');

  useEffect(() => {
    if (!enabled) return undefined;

    let temporizador;
    const programar = () => {
      window.clearTimeout(temporizador);
      temporizador = window.setTimeout(() => {
        Promise.resolve().then(() => recargarRef.current?.()).catch(() => {});
      }, debounce);
    };
    const unsubscribe = suscribirseCambios((evento) => {
      if (evento.tipo !== 'RECONEXION' && (tablas.length && !tablas.includes(evento.tabla)
        || filtroRef.current && !filtroRef.current(evento))) return;
      programar();
    });
    const alVolver = () => { if (document.visibilityState === 'visible') programar(); };
    const respaldo = window.setInterval(() => {
      if (!conectadoRef.current && navigator.onLine) alVolver();
    }, 45_000);
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('online', alVolver);

    return () => {
      window.clearTimeout(temporizador);
      window.clearInterval(respaldo);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('online', alVolver);
      unsubscribe();
    };
  }, [suscribirseCambios, claveTablas, debounce, enabled]);
}

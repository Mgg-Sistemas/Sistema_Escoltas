import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export function useAccionRapida(accion, habilitada, iniciar) {
  const { key, pathname, search, hash, state } = useLocation();
  const navegar = useNavigate();
  const telefono = new URLSearchParams(search).get('telefono') === '1';
  const abierta = habilitada && state?.accionRapida === accion;
  const iniciada = useRef(null);

  useEffect(() => {
    if (!abierta || !iniciar || iniciada.current === key) return;
    iniciada.current = key;
    iniciar();
  }, [abierta, iniciar, key]);

  return {
    abierta,
    cerrar: () => navegar({ pathname, search, hash }, { replace: true, state: null }),
    volver: () => navegar(telefono ? '/?telefono=1' : '/', { replace: true }),
  };
}

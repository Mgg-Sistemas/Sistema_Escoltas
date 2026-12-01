import React, { useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { useEstadoFotoPersonal } from '../lib/fotosPersonal.js';

export default function FotoConCarga({ referencia, archivo, alt = '', className = '', claseImagen = '', alternativa, loading = 'lazy' }) {
  const { url, cargando } = useEstadoFotoPersonal(referencia, archivo);
  const [resultado, setResultado] = useState(null);
  const lista = resultado?.url === url && resultado.cargada;
  const fallida = resultado?.url === url && resultado.cargada === false;
  const esperando = cargando || Boolean(url && !lista && !fallida);

  return (
    <span className={`relative inline-grid shrink-0 place-items-center overflow-hidden ${className}`}
      aria-busy={esperando || undefined}>
      {url && !fallida && (
        <img key={url} src={url} alt={alt} loading={loading} decoding="async"
          onLoad={() => setResultado({ url, cargada: true })}
          onError={() => setResultado({ url, cargada: false })}
          className={`absolute inset-0 h-full w-full ${lista ? '' : 'opacity-0'} ${claseImagen}`} />
      )}
      {esperando ? <LoaderCircle className="h-1/2 max-h-8 w-1/2 max-w-8 motion-safe:animate-spin" role="img" aria-label="Cargando foto" />
        : !lista && alternativa}
    </span>
  );
}

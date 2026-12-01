import React, { useRef } from 'react';
import { Camera, ImagePlus } from 'lucide-react';
import FotoConCarga from './FotoConCarga.jsx';
import { Button } from './ui.jsx';
import { validarFoto } from '../lib/fotosPersonal.js';

const FORMATOS = 'image/jpeg,image/png,image/webp,image/avif';

export default function SelectorFotoPersonal({
  referencia,
  archivo,
  onSeleccionar,
  onError,
  disabled,
  label = 'Foto del personal',
  previewClassName = 'h-24 w-24 rounded-xl object-cover',
}) {
  const galeria = useRef(null);
  const camara = useRef(null);
  const aceptar = (elegida) => {
    if (!elegida) return;
    const error = validarFoto(elegida);
    if (error) return onError(error);
    onSeleccionar(elegida);
  };

  const seleccionar = (evento) => {
    aceptar(evento.currentTarget.files?.[0]);
    evento.currentTarget.value = '';
  };

  return (
    <fieldset className="space-y-3 rounded-xl border border-slate-700 p-3 sm:col-span-2" disabled={disabled}
      onDragOver={(evento) => {
        if (evento.dataTransfer.types.includes('Files')) evento.preventDefault();
      }}
      onDrop={(evento) => {
        if (!evento.dataTransfer.types.includes('Files')) return;
        evento.preventDefault();
        if (!disabled) aceptar(evento.dataTransfer.files?.[0]);
      }}>
      <legend className="px-2 text-sm font-semibold">{label}</legend>
      {(archivo || referencia) && <FotoConCarga referencia={referencia} archivo={archivo} loading="eager"
        alt={`Vista previa de ${label}`} className={previewClassName} claseImagen={previewClassName.includes('object-contain') ? 'object-contain' : 'object-cover'}
        alternativa={<span className="p-2 text-xs">Foto no disponible</span>} />}
      <input ref={galeria} type="file" accept={FORMATOS} hidden onChange={seleccionar} />
      <input ref={camara} type="file" accept={FORMATOS} capture="environment" hidden onChange={seleccionar} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" leftIcon={ImagePlus} onClick={() => galeria.current?.click()}>Elegir de la galería</Button>
        <Button type="button" size="sm" variant="outline" leftIcon={Camera} onClick={() => camara.current?.click()}>Tomar foto</Button>
        {archivo && <Button type="button" size="sm" variant="ghost" onClick={() => onSeleccionar(null)}>Descartar selección</Button>}
      </div>
      <p className="text-xs text-slate-400">Arrastra una imagen aquí o elígela con los botones. JPG, PNG, WebP o AVIF, hasta 5 MB.</p>
    </fieldset>
  );
}

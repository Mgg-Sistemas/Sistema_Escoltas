import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, Select } from './ui.jsx';

export default function SelectorConCreacion({
  label,
  value,
  options = [],
  placeholder = 'Seleccionar…',
  nuevoPlaceholder = 'Escribe el nuevo valor…',
  onChange,
  onCrear,
  disabled = false,
}) {
  const [creando, setCreando] = useState(false);
  const [nuevoValor, setNuevoValor] = useState('');
  const [guardando, setGuardando] = useState(false);

  const confirmarNuevo = async () => {
    const limpio = nuevoValor.trim();
    if (!limpio) return;
    setGuardando(true);
    try {
      const resultado = await onCrear?.(limpio);
      const valorFinal = resultado !== undefined && resultado !== null ? String(resultado) : limpio;
      onChange?.({ target: { value: valorFinal }, currentTarget: { value: valorFinal } });
      setNuevoValor('');
      setCreando(false);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-end gap-1.5">
        <div className="min-w-0 flex-1">
          <Select
            label={label}
            value={value}
            disabled={disabled || guardando}
            onChange={onChange}
          >
            <option value="">{placeholder}</option>
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </Select>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          leftIcon={Plus}
          disabled={disabled || guardando}
          title={`Añadir nuevo en ${label}`}
          onClick={() => setCreando((prev) => !prev)}
          className="mb-0.5 shrink-0"
        >
          Nuevo
        </Button>
      </div>
      {creando && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#ff8a00]/40 bg-slate-900/90 p-2">
          <input
            type="text"
            value={nuevoValor}
            onChange={(e) => setNuevoValor(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                confirmarNuevo();
              } else if (e.key === 'Escape') {
                setCreando(false);
              }
            }}
            placeholder={nuevoPlaceholder}
            className="min-h-9 min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#ff8a00] focus:outline-none"
          />
          <Button type="button" size="sm" variant="primary" loading={guardando} onClick={confirmarNuevo}>
            Añadir
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={guardando} onClick={() => setCreando(false)}>
            Cancelar
          </Button>
        </div>
      )}
    </div>
  );
}

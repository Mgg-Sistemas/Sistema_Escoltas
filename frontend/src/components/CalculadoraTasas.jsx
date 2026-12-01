import React, { useState } from 'react';
import { calcular } from '../lib/calculoMonedas.ts';
import { Input, Select } from './ui.jsx';

const MONEDAS = [
  { value: 'VES', label: 'Bolívares', tasa: null },
  { value: 'USD', label: 'Dólares BCV', tasa: 'bcv_usd' },
  { value: 'EUR', label: 'Euros BCV', tasa: 'bcv_eur' },
  { value: 'USDT', label: 'USDT Binance', tasa: 'pmp_binance' },
];
const ALIAS = new Map(Object.entries({ BS: 'VES', VES: 'VES', BOLIVARES: 'VES', BOLÍVARES: 'VES', '$': 'USD', USD: 'USD', DÓLARES: 'USD', DOLARES: 'USD', '€': 'EUR', EUR: 'EUR', EUROS: 'EUR', USDT: 'USDT' }));
const formato = new Intl.NumberFormat('es-VE', { maximumFractionDigits: 6 });

export default function CalculadoraTasas({ tasas }) {
  const [expresion, setExpresion] = useState('');
  const [destino, setDestino] = useState('VES');
  const equivalencias = new Map(MONEDAS.map(({ value, tasa }) => [value, tasa ? Number(tasas?.[tasa]) : 1])
    .filter(([, valor]) => Number.isFinite(valor) && valor > 0));
  let resultado;
  let error;
  try {
    resultado = calcular(expresion, ALIAS, equivalencias, (moneda) => moneda, (moneda) => moneda);
  } catch (problema) {
    error = problema.message;
  }
  const cambio = equivalencias.get(destino);
  const conversion = resultado && (resultado.valor.dim === 0 ? resultado.valor.bs : cambio ? resultado.valor.bs / cambio : null);
  return (
    <div className="space-y-4">
      <Input label="Operación" conservarFormato value={expresion} maxLength={200}
        onChange={(e) => setExpresion(e.target.value)} placeholder="Ej. (40 USD + 10 EUR) / 2" error={error} />
      <Select label="Mostrar resultado en" value={destino} onChange={(e) => setDestino(e.target.value)} options={MONEDAS} />
      {resultado && (
        <div className="rounded-xl border border-slate-700 p-4" aria-live="polite">
          <p className="text-sm">{resultado.comoSeLeyo}</p>
          <strong className="text-xl">{conversion === null ? 'Tasa no disponible' : formato.format(conversion) +
            (resultado.valor.dim === 0 ? '' : ' ' + destino)}</strong>
        </div>
      )}
      <p className="text-sm">{tasas ? 'Tasas activas · ' + (tasas.fecha_valor || tasas.fecha || 'Fecha sin indicar')
        + (tasas.fuente ? ' · ' + tasas.fuente : '') : 'Las tasas todavía no están disponibles. Puedes hacer operaciones sin moneda.'}</p>
    </div>
  );
}

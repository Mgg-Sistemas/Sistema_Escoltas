import React, { useMemo, useState } from 'react';
import { Calculator, RefreshCw } from 'lucide-react';
import { calcular } from '../lib/calculoMonedas.ts';

const MONEDAS = [
  { value: 'VES', label: 'Bs.', nombre: 'Bolívares', tasa: null },
  { value: 'USD', label: '$ USD', nombre: 'Dólares BCV', tasa: 'bcv_usd' },
  { value: 'EUR', label: '€ EUR', nombre: 'Euros BCV', tasa: 'bcv_eur' },
  { value: 'USDT', label: 'USDT', nombre: 'USDT Binance', tasa: 'pmp_binance' },
];

const EJEMPLOS = ['(40 USD + 10 EUR) / 2', '850 usdt * 1,16', '1200 USD - 340,50 EUR'];

const ALIAS = new Map(Object.entries({
  BS: 'VES',
  BSS: 'VES',
  VES: 'VES',
  BOLIVARES: 'VES',
  'BOLÍVARES': 'VES',
  '$': 'USD',
  USD: 'USD',
  DOLAR: 'USD',
  DOLARES: 'USD',
  'DÓLARES': 'USD',
  '€': 'EUR',
  EUR: 'EUR',
  EURO: 'EUR',
  EUROS: 'EUR',
  USDT: 'USDT',
}));

const formato = new Intl.NumberFormat('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 4 });

export default function CalculadoraTasas({ tasas }) {
  const [expresion, setExpresion] = useState('');
  const [destino, setDestino] = useState('VES');

  const equivalencias = useMemo(
    () => new Map(
      MONEDAS.map(({ value, tasa }) => [value, tasa ? Number(tasas?.[tasa]) : 1])
        .filter(([, valor]) => Number.isFinite(valor) && valor > 0),
    ),
    [tasas],
  );

  let resultado = null;
  let error = '';
  try {
    resultado = calcular(expresion, ALIAS, equivalencias, (moneda) => moneda, (moneda) => moneda);
  } catch (problema) {
    error = problema.message;
  }

  const esDinero = resultado?.valor?.dim === 1;
  const cambio = equivalencias.get(destino);
  const conversion = resultado
    ? (resultado.valor.dim === 0 ? resultado.valor.bs : cambio ? resultado.valor.bs / cambio : null)
    : null;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-700/80 bg-[#141820] p-4 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#ff8a00]/15 text-[#ff8a00]">
            <Calculator className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-300">Calcular y convertir</p>
            <p className="text-[11px] text-slate-400">Estilo Lacanterra · Opera varias monedas en una sola expresión</p>
          </div>
        </div>
        {expresion && (
          <button
            type="button"
            onClick={() => setExpresion('')}
            className="inline-flex items-center gap-1 rounded-full border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:border-[#ff8a00] hover:text-white"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" /> Limpiar
          </button>
        )}
      </div>

      <div>
        <input
          type="text"
          maxLength={200}
          value={expresion}
          onChange={(e) => setExpresion(e.target.value)}
          placeholder="(300 USD + 120 EUR) / 3"
          aria-label="Operación a calcular"
          spellCheck={false}
          autoComplete="off"
          className={`min-h-11 w-full rounded-xl border bg-slate-900/90 px-3.5 font-mono text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
            error
              ? 'border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-700 focus:border-[#ff8a00] focus:ring-[#ff8a00]/20'
          }`}
        />

        {!expresion && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {EJEMPLOS.map((ej) => (
              <button
                key={ej}
                type="button"
                onClick={() => setExpresion(ej)}
                className="rounded-full border border-slate-700/80 bg-slate-900/70 px-3 py-1 font-mono text-xs text-slate-300 transition-colors hover:border-[#ff8a00]/60 hover:text-white"
              >
                {ej}
              </button>
            ))}
          </div>
        )}
      </div>

      {(!resultado || esDinero) && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-slate-400">Mostrar en:</span>
          {MONEDAS.map((m) => {
            const disponible = equivalencias.has(m.value);
            const activo = destino === m.value;
            return (
              <button
                key={m.value}
                type="button"
                disabled={!disponible}
                onClick={() => setDestino(m.value)}
                title={disponible ? m.nombre : `${m.nombre} sin tasa disponible`}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  activo
                    ? 'border-[#ff8a00] bg-[#ff8a00]/15 text-[#ffd07a]'
                    : 'border-slate-700 bg-slate-900/60 text-slate-300 hover:border-slate-500 hover:text-white'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      )}

      {error && <p role="alert" className="text-xs font-medium text-rose-400">{error}</p>}

      {resultado && (
        <div className="border-t border-slate-800 pt-3" aria-live="polite">
          <p className="font-mono text-2xl font-extrabold tracking-tight text-emerald-400 tabular-nums">
            {conversion === null
              ? 'Tasa no disponible'
              : `${destino === 'VES' && esDinero ? 'Bs. ' : ''}${formato.format(conversion)}${esDinero && destino !== 'VES' ? ` ${destino}` : ''}`}
          </p>
          <p className="mt-1 break-words font-mono text-xs text-slate-400">
            {resultado.comoSeLeyo}
            {!esDinero ? ' · sin moneda' : ''}
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-400">
        <span>
          {tasas
            ? `Tasas activas · ${tasas.fecha_valor || tasas.fecha || 'Hoy'}${tasas.fuente ? ` · ${tasas.fuente}` : ''}`
            : 'Tasas no disponibles todavía. Puedes operar cantidades sin moneda.'}
        </span>
      </div>
    </div>
  );
}

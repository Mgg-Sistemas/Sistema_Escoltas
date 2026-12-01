import React from 'react';
import { formatearCeldaReporte } from './reporteModuloMoldeable.ts';
import type { Celda, ModeloReporte, Preferencias } from './reporteModuloMoldeable.ts';

interface Props { modelo: ModeloReporte; presentacion: Preferencias['presentacion']; pagina: number; }
export const FILAS_PREVIA = 20;
const mostrar = (valor: Celda) => formatearCeldaReporte(valor);

export default function VistaPreviaReporte({ modelo, presentacion, pagina }: Props) {
  const { columnas, columnasNumericas, filas, totales, totalesPorMoneda, kpis, ranking } = modelo;
  const numericas = new Set(columnasNumericas);
  const pies = [totales, ...totalesPorMoneda];
  const inicio = (pagina - 1) * FILAS_PREVIA;
  const previa = filas.slice(inicio, inicio + FILAS_PREVIA);
  return (
    <section className="space-y-3">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {kpis.map(([nombre, valor]) => (
          <div key={nombre} className="min-w-0 rounded-lg border border-slate-700 bg-slate-900/50 p-2.5">
            <dt className="break-words text-xs text-slate-400">{nombre}</dt>
            <dd className="break-words font-semibold tabular-nums text-slate-100">{mostrar(valor)}</dd>
          </div>
        ))}
      </dl>
      {modelo.monedasMixtas && <p className="text-sm text-amber-300">Los importes de distintas monedas se muestran por separado sin conversión implícita.</p>}
      {ranking.length > 0 && modelo.cantidad > 1 && ranking.some(([, n]) => n > 1) && (
        <p className="text-sm text-slate-300">Mayor número de registros · {ranking.map(([nombre, cantidad]) => nombre + ' (' + cantidad + ')').join(' · ')}</p>
      )}
      {!filas.length ? <p role="status" className="rounded-lg border border-slate-700 p-4 text-slate-300">No hay registros para los filtros seleccionados.</p>
        : presentacion === 'fichas' ? (
          <div className="grid gap-3 md:grid-cols-2">
            {[...previa, ...pies].map((fila, indice) => (
              <article key={indice} className="min-w-0 rounded-xl border border-slate-700 bg-slate-900/40 p-3">
                <h3 className="mb-2 font-semibold text-brand-300">{indice >= previa.length ? 'Totales' : 'Ficha ' + (inicio + indice + 1)}</h3>
                <dl className="space-y-1">
                  {columnas.map((nombre, i) => (
                    <div key={nombre} className="grid grid-cols-2 gap-2 break-words text-sm">
                      <dt className="text-slate-400">{nombre}</dt>
                      <dd className={numericas.has(i) ? 'text-right tabular-nums' : ''}>{mostrar(fila[i])}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>
        ) : (
          <div role="region" aria-label="Vista previa tabular" tabIndex={0}
            className="overflow-x-auto rounded-xl border border-slate-700">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#1e293b] text-white"><tr>
                {columnas.map((nombre, i) => (
                  <th key={nombre} scope="col" className={`min-w-24 px-3 py-2 ${numericas.has(i) ? 'text-right' : ''}`}>{nombre}</th>
                ))}
              </tr></thead>
              <tbody className="divide-y divide-slate-700">
                {previa.map((fila, n) => <tr key={n} className="hover:bg-slate-800/40">
                  {fila.map((valor, i) => (
                    <td key={i} className={`max-w-64 break-words px-3 py-2 ${numericas.has(i) ? 'text-right tabular-nums' : ''}`}>{mostrar(valor)}</td>
                  ))}
                </tr>)}
              </tbody>
              <tfoot>{pies.map((fila, n) => <tr key={n} aria-label="Totales del reporte" className="border-t-2 border-slate-600 bg-slate-800/60 font-semibold">
                {fila.map((valor, i) => (
                  <td key={i} className={`px-3 py-2 ${numericas.has(i) ? 'text-right tabular-nums' : ''}`}>{mostrar(valor)}</td>
                ))}
              </tr>)}</tfoot>
            </table>
          </div>
        )}
    </section>
  );
}

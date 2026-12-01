import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Menu, ShieldCheck } from 'lucide-react';

const claseAcceso =
  'flex min-h-24 w-full flex-col items-start justify-center gap-2 rounded-2xl border border-slate-800 bg-[#161a22] p-4 text-left text-sm font-bold text-slate-100 hover:border-[#ff8a00] hover:bg-[#1c222b] transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff8a00] shadow-md';

export default function VistaTelefono({ accesos, alNavegar, alAbrirMenu, misPantallas = false, nombre }) {
  // Límite estricto de 6 controles en pantalla (hasta 5 accesos + 1 botón Más, o 6 accesos si no hay menú)
  const accesosVisibles = alAbrirMenu ? accesos.slice(0, 5) : accesos.slice(0, 6);

  return (
    <section className="mx-auto w-full max-w-md rounded-3xl border border-slate-800 bg-[#0e1217] p-5 sm:p-6 shadow-2xl select-none" aria-label="Inicio para teléfono">
      <header className="mb-6 flex items-center gap-3 border-b border-slate-800 pb-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#ff8a00] to-[#ffd54a] p-0.5 shadow-md">
          <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-[#14171c]">
            <ShieldCheck className="h-5 w-5 text-[#ff8a00]" aria-hidden="true" />
          </div>
        </div>
        <div>
          <h1 className="text-lg font-black tracking-tight text-slate-100 leading-none">
            {misPantallas ? 'Mis pantallas' : 'ESCOLTAS'}
          </h1>
          <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-[#ff8a00] mt-0.5">
            {misPantallas ? nombre || 'Escolta' : 'Seguridad y Vigilancia'}
          </p>
        </div>
      </header>

      {/* Grid oficial de máximo 6 botones limpios (accesos permitidos + Más) */}
      <nav aria-label="Accesos principales" className={misPantallas ? 'grid gap-3' : 'grid grid-cols-2 gap-3.5'}>
        {accesosVisibles.map(({ to, etiqueta, descripcion, icon: Icono }) => (
          <Link key={to} to={to + "?telefono=1"} onClick={alNavegar} className={misPantallas
              ? 'group flex min-h-20 items-center gap-3 rounded-2xl border border-[#414853] bg-[#2b3038] p-3 text-slate-100 transition-colors hover:border-[#ff8a00] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ff8a00]'
              : claseAcceso}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800 border border-slate-700/60 text-[#ff8a00]">
              {Icono ? <Icono className="h-5 w-5" aria-hidden="true" /> : <ShieldCheck className="h-5 w-5" aria-hidden="true" />}
            </div>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-slate-100">{etiqueta}</span>
              {misPantallas && descripcion && <span className="mt-0.5 block text-xs text-slate-300">{descripcion}</span>}
            </span>
            {misPantallas && <ArrowRight className="h-4 w-4 shrink-0 text-[#ff8a00]" aria-hidden="true" />}
          </Link>
        ))}

        {alAbrirMenu && <button type="button" onClick={alAbrirMenu} className={claseAcceso}>
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-800 border border-slate-700/60 text-[#ffd54a]">
            <Menu className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="text-sm font-black text-slate-100">Más</span>
        </button>}
      </nav>
      {!accesos.length && <p className="mt-4 text-sm text-slate-300">Tu rol no tiene pantallas de teléfono disponibles.</p>}
    </section>
  );
}
